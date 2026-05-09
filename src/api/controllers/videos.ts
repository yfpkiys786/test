import _ from 'lodash';
import { Context } from 'koa';
import crypto from 'crypto';
import axios from 'axios';

import APIException from '@/lib/exceptions/APIException.ts';
import EX from '@/api/consts/exceptions.ts';
import { createParser } from 'eventsource-parser';
import logger from '@/lib/logger.ts';
import util from '@/lib/util.ts';

// GLM API 配置 - 根据抓包数据更新
const GLM_API_BASE = 'https://chatglm.cn/chatglm/video-api/v1';
const GLM_WEB_BASE = 'https://chatglm.cn/chatglm/backend-api';
const SIGN_SECRET = '8a1317a7468aa3ad86e997d08f3f31cb';

// Token 缓存
const tokenCache = new Map<string, {
  token: string;
  refreshToken: string;
  expiresAt: number;
}>();

/**
 * 生成请求签名（MD5方式，与chat.ts保持一致）
 */
async function generateSign() {
  const e = Date.now();
  const A = e.toString();
  const t = A.length;
  const o = A.split("").map((e: string) => Number(e));
  const i = o.reduce(((e: number, A: number) => e + A), 0) - o[t - 2];
  const a = i % 10;
  const timestamp = A.substring(0, t - 2) + a + A.substring(t - 1, t);
  const nonce = util.uuid(false);
  const sign = crypto.createHash('md5').update(`${timestamp}-${nonce}-${SIGN_SECRET}`).digest('hex');
  return {
    timestamp,
    nonce,
    sign
  };
}

/**
 * 请求访问令牌
 */
async function requestToken(apikey: string): Promise<string> {
  try {
    const response = await axios.post(`${GLM_WEB_BASE}/assistant/conversation`, {
      assistant_id: apikey
    }, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    
    return response.data.result?.token || '';
  } catch (error) {
    logger.error('获取token失败:', error);
    throw new APIException(EX.API_REQUEST_FAILED, '获取访问令牌失败');
  }
}

/**
 * 刷新访问令牌
 */
async function acquireToken(refreshToken: string): Promise<string> {
  try {
    const response = await axios.post(`${GLM_WEB_BASE}/assistant/conversation/refresh`, {
      refresh_token: refreshToken
    }, {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
      }
    });
    
    return response.data.result?.token || '';
  } catch (error) {
    logger.error('刷新token失败:', error);
    throw new APIException(EX.API_REQUEST_FAILED, '刷新访问令牌失败');
  }
}

/**
 * 获取有效的访问令牌
 */
async function getValidToken(apikey: string): Promise<string> {
  const cached = tokenCache.get(apikey);
  
  if (cached && cached.expiresAt > Date.now()) {
    return cached.token;
  }
  
  let newToken: string;
  if (cached?.refreshToken) {
    try {
      newToken = await acquireToken(cached.refreshToken);
    } catch (error) {
      newToken = await requestToken(apikey);
    }
  } else {
    newToken = await requestToken(apikey);
  }
  
  tokenCache.set(apikey, {
    token: newToken,
    refreshToken: cached?.refreshToken || newToken,
    expiresAt: Date.now() + 3600000
  });
  
  return newToken;
}

/**
 * 视频生成
 */
export default async function generateVideos(ctx: Context) {
  const body = ctx.request.body as any;
  
  const authorization = ctx.request.headers.authorization;
  if (!authorization || !authorization.startsWith('Bearer ')) {
    throw new APIException(EX.API_REQUEST_PARAMS_INVALID, '缺少有效的Authorization头');
  }
  
  const apikey = authorization.replace('Bearer ', '');
  
  // 提取基础参数（支持多种请求格式）
  let prompt = body.prompt || body.input || '';
  let image_url = body.image_url || body.image_url || '';
  
  // 分辨率参数 - 从抓包数据获取正确的参数名
  let generation_ratio_width = body.generation_ratio_width || body.width || 800;
  let generation_ratio_height = body.generation_ratio_height || body.height || 800;
  
  // 默认参数（根据抓包数据）
  let generation_pattern = 1;        // 生成模式
  let resolution = 2;                // 分辨率级别
  let fps = 0;                       // 帧率
  let duration = 1;                  // 时长
  let generation_ai_audio = 0;       // 是否生成音频
  let activity_type = 0;             // 活动类型
  let label_watermark = 1;           // 是否去水印
  let generation_type = '';          // 生成类型
  
  // 如果是ChatGLM格式的请求，从base_parameter_extra中提取参数
  if (body.base_parameter_extra) {
    const baseParams = body.base_parameter_extra;
    generation_pattern = baseParams.generation_pattern ?? generation_pattern;
    resolution = baseParams.resolution ?? resolution;
    fps = baseParams.fps ?? fps;
    duration = baseParams.duration ?? duration;
    generation_ai_audio = baseParams.generation_ai_audio ?? generation_ai_audio;
    generation_ratio_width = baseParams.generation_ratio_width ?? generation_ratio_width;
    generation_ratio_height = baseParams.generation_ratio_height ?? generation_ratio_height;
    activity_type = baseParams.activity_type ?? activity_type;
    label_watermark = baseParams.label_watermark ?? label_watermark;
    generation_type = baseParams.generation_type ?? generation_type;
    prompt = baseParams.prompt || prompt;
  }
  
  if (!prompt) {
    throw new APIException(EX.API_REQUEST_PARAMS_INVALID, 'prompt参数不能为空');
  }
  
  try {
    const accessToken = await getValidToken(apikey);
    const signInfo = await generateSign();
    
    // 构建请求数据（根据抓包数据格式）
    const requestData = {
      prompt: prompt,
      conversation_id: "",
      source_list: [],
      base_parameter_extra: {
        generation_pattern: generation_pattern,
        resolution: resolution,
        fps: fps,
        duration: duration,
        generation_ai_audio: generation_ai_audio,
        generation_ratio_width: generation_ratio_width,
        generation_ratio_height: generation_ratio_height,
        activity_type: activity_type,
        label_watermark: label_watermark,
        generation_type: generation_type,
        prompt: prompt
      }
    };
    
    // 如果有图片URL，添加到请求中
    if (image_url) {
      (requestData as any).image_url = image_url;
    }
    
    // 构建请求头（根据抓包数据）
    const headers = {
      'Content-Type': 'application/json;charset=UTF-8',
      'Authorization': `Bearer ${accessToken}`,
      'X-Request-ID': util.uuid(false),
      'X-App-Platform': 'pc',
      'App-Name': 'chatglm',
      'Sec-Ch-Ua-Platform': '"Windows"',
      'X-Device-Id': signInfo.nonce,
      'Sec-Ch-Ua': '"Chromium";v="148", "Microsoft Edge";v="148", "Not/A)Brand";v="99"',
      'Sec-Ch-Ua-Mobile': '?0',
      'X-Device-Model': '',
      'Accept': 'application/json, text/plain, */*',
      'X-Device-Brand': '',
      'X-Nonce': signInfo.nonce,
      'X-Timestamp': signInfo.timestamp,
      'X-App-Fr': 'default',
      'X-Lang': 'zh',
      'X-Sign': signInfo.sign,
      'X-App-Version': '0.0.1',
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/148.0.0.0 Safari/537.36 Edg/148.0.0.0',
      'Dnt': '1',
      'Origin': 'https://chatglm.cn',
      'Sec-Fetch-Site': 'same-origin',
      'Sec-Fetch-Mode': 'cors',
      'Sec-Fetch-Dest': 'empty',
      'Accept-Encoding': 'gzip, deflate, br, zstd',
      'Accept-Language': 'zh-CN,zh;q=0.9'
    };
    
    logger.info('发送视频生成请求:', {
      url: `${GLM_API_BASE}/chat`,
      prompt: prompt.substring(0, 50) + '...',
      width: generation_ratio_width,
      height: generation_ratio_height
    });
    
    const response = await axios.post(`${GLM_API_BASE}/chat`, requestData, {
      headers: headers,
      timeout: 300000
    });
    
    if (response.data.error) {
      logger.error('GLM API返回错误:', response.data.error);
      throw new APIException(EX.API_REQUEST_FAILED, response.data.error.message || '视频生成失败');
    }
    
    // 根据实际响应格式返回结果
    const result = {
      object: 'list',
      data: response.data.data?.map((item: any) => ({
        url: item.url,
        revised_prompt: item.revised_prompt || prompt
      })) || []
    };
    
    ctx.body = {
      code: 0,
      message: 'success',
      data: result
    };
    
  } catch (error) {
    logger.error('视频生成失败:', error);
    
    if (error instanceof APIException) {
      throw error;
    }
    
    if (error.response?.status === 401) {
      tokenCache.delete(apikey);
      throw new APIException(EX.API_REQUEST_FAILED, '访问令牌已过期，请重试');
    }
    
    if (error.response?.status === 429) {
      throw new APIException(EX.API_REQUEST_FAILED, '请求过于频繁，请稍后重试');
    }
    
    if (error.code === 'ECONNABORTED') {
      throw new APIException(EX.API_REQUEST_FAILED, '视频生成超时，请稍后重试');
    }
    
    throw new APIException(EX.API_REQUEST_FAILED, '视频生成服务暂时不可用');
  }
}
