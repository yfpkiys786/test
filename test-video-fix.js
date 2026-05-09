const axios = require('axios');
const crypto = require('crypto');
const { v1: uuid } = require('uuid');

console.log('========== 测试视频生成 API ==========\n');

// 配置
const accessToken = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJ3ZzE5ODMwMCIsImV4cCI6MTc3ODM3OTE0NywibmJmIjoxNzc4MjkyNzQ3LCJpYXQiOjE3NzgyOTI3NDcsImp0aSI6IjMxNzEwYWZkY2M0OTQwM2M4YTJlNmMxNzY2MmQ3YThmIiwidWlkIjoiNjVmOThmZDU2MzMwZDEyNzQwMDFmYzYwIiwiZGV2aWNlX2lkIjoiYjNmZDBhMzkzZjRjNDg3Zjk1NDJkNjJiZGQ2ZGY3OTgiLCJ0eXBlIjoiYWNjZXNzIn0.areRcf1jrh44eqd1P9Oow0symbl5m8J1up7Rp7cTIC0';
const SIGN_SECRET = '8a1317a7468aa3ad86e997d08f3f31cb';

// 生成签名
function generateSign() {
  const e = Date.now();
  const A = e.toString();
  const t = A.length;
  const o = A.split("").map((e) => Number(e));
  const i = o.reduce(((e, A) => e + A), 0) - o[t - 2];
  const a = i % 10;
  const timestamp = A.substring(0, t - 2) + a + A.substring(t - 1, t);
  const nonce = uuid().replace(/\-/g, "");
  const sign = crypto.createHash('md5').update(`${timestamp}-${nonce}-${SIGN_SECRET}`).digest('hex');
  return {
    timestamp,
    nonce,
    sign
  };
}

async function testVideoGeneration() {
  const signInfo = generateSign();
  
  // 测试数据（模拟抓包数据）
  const requestData = {
    prompt: '纯灰色棚拍背景，左上角"罗蒙ROMON"logo静止不动。模特正面站立，姿态松弛，右手插袋，左手垂放，仅存在几乎不可察觉的呼吸微动。',
    conversation_id: "",
    source_list: ["69fea332ba4e6f05d3dae1c8"],
    base_parameter_extra: {
      generation_pattern: 1,
      resolution: 2,
      fps: 0,
      duration: 1,
      generation_ai_audio: 0,
      generation_ratio_width: 800,
      generation_ratio_height: 800,
      activity_type: 0,
      label_watermark: 1,
      generation_type: "",
      prompt: '纯灰色棚拍背景，左上角"罗蒙ROMON"logo静止不动。模特正面站立，姿态松弛，右手插袋，左手垂放，仅存在几乎不可察觉的呼吸微动。'
    }
  };

  const headers = {
    'Content-Type': 'application/json;charset=UTF-8',
    'Authorization': `Bearer ${accessToken}`,
    'X-Request-ID': uuid().replace(/\-/g, ""),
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

  console.log('请求参数:');
  console.log('URL: https://chatglm.cn/chatglm/video-api/v1/chat');
  console.log('分辨率:', requestData.base_parameter_extra.generation_ratio_width, 'x', requestData.base_parameter_extra.generation_ratio_height);
  console.log('generation_pattern:', requestData.base_parameter_extra.generation_pattern);
  console.log('resolution:', requestData.base_parameter_extra.resolution);
  console.log();

  try {
    const response = await axios.post(
      'https://chatglm.cn/chatglm/video-api/v1/chat',
      requestData,
      {
        headers: headers,
        timeout: 30000,
        validateStatus: () => true
      }
    );

    console.log('响应状态:', response.status);
    console.log('响应数据:', JSON.stringify(response.data, null, 2));
    
    if (response.data.error) {
      console.log('\n========== 请求失败 ==========');
      console.log('错误代码:', response.data.error.code);
      console.log('错误信息:', response.data.error.message);
    } else {
      console.log('\n========== 请求成功 ==========');
      console.log('chat_id:', response.data.data?.chat_id);
      console.log('状态:', response.data.data?.status);
    }
  } catch (error) {
    console.log('\n========== 请求异常 ==========');
    console.log('错误信息:', error.message);
    if (error.response) {
      console.log('响应状态:', error.response.status);
      console.log('响应数据:', JSON.stringify(error.response.data, null, 2));
    }
  }
}

testVideoGeneration();
