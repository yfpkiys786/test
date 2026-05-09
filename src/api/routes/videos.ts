import _ from "lodash";

import Request from "@/lib/request/Request.ts";
import chat from "@/api/controllers/chat.ts";
import util from "@/lib/util.ts";
import APIException from "@/lib/exceptions/APIException.ts";
import EX from "@/api/consts/exceptions.ts";
import { VideoTaskStatusResponse } from "@/lib/interfaces/IVideoTaskStatus.ts";
import { resolveRefreshToken } from "@/api/auth.ts";
import logger from "@/lib/logger.ts";

const RATIO_MAP: Record<string, { width: number; height: number }> = {
  "1:1":   { width: 800, height: 800 },
  "16:9":  { width: 1280, height: 720 },
  "9:16":  { width: 720, height: 1280 },
  "4:3":   { width: 960, height: 720 },
  "3:4":   { width: 720, height: 960 },
};

const DURATION_MAP: Record<string, number> = {
  "5s": 1,
  "10s": 2,
  "1": 1,
  "2": 2,
};

export default {

  prefix: "/v1/videos",

  get: {
    "/status/:chatId": async (request: Request) => {
      request
        .validate("params.chatId", _.isString);
      
      const token = resolveRefreshToken(request.headers.authorization);
      const { chatId } = request.params;
      
      const result = await chat.getVideoTaskStatus(chatId, token);
      
      return {
        status: 0,
        message: "success",
        result,
        rid: util.uuid(false)
      };
    },
    
    "/chat": async (request: Request) => {
      request
        .validate("body.prompt", _.isString);
      
      const token = resolveRefreshToken(request.headers.authorization);
      const { prompt, conversation_id = '', base_parameter_extra, source_list } = request.body;
      
      const generationPattern = base_parameter_extra?.generation_pattern ?? 1;
      const resolution = base_parameter_extra?.resolution ?? 2;
      const fps = base_parameter_extra?.fps ?? 0;
      const duration = base_parameter_extra?.duration ?? 1;
      const ratioWidth = base_parameter_extra?.generation_ratio_width ?? 800;
      const ratioHeight = base_parameter_extra?.generation_ratio_height ?? 800;
      const generationAiAudio = base_parameter_extra?.generation_ai_audio ?? 0;
      const labelWatermark = base_parameter_extra?.label_watermark ?? 1;
      const activityType = base_parameter_extra?.activity_type ?? 0;
      const generationType = base_parameter_extra?.generation_type ?? "";
      
      logger.info('收到ChatGLM格式的视频生成请求:', {
        prompt: prompt.substring(0, 50) + '...',
        conversation_id,
        source_list,
        resolution,
        ratioWidth,
        ratioHeight
      });
      
      const options = {
        imageUrl: '',
        labelWatermark,
        options: {
          generationPattern,
          resolution,
          fps,
          duration,
          ratioWidth,
          ratioHeight,
          generationAiAudio,
          activityType,
          generationType,
          sourceList: source_list || []
        }
      };
      
      const data = await chat.generateVideos(
        'cogvideox',
        prompt,
        token,
        options,
        conversation_id
      );
      
      const chatId = data.length > 0 ? data[0].chat_id : null;
      
      return {
        code: 0,
        message: 'success',
        data: {
          chat_id: chatId,
          conversation_id: conversation_id || chatId,
          status: 'processing',
          message: '视频生成任务已提交，请使用chat_id查询状态'
        }
      };
    }
  },

  post: {

    "/generations": async (request: Request) => {
      request
        .validate("body.prompt", _.isString)
        .validate("body.model", (v) => _.isUndefined(v) || _.isString(v))
        .validate("body.conversation_id", (v) => _.isUndefined(v) || _.isString(v))
        .validate("body.images", (v) => _.isUndefined(v) || _.isString(v) || _.isArray(v))
        .validate("body.ratio", (v) => _.isUndefined(v) || _.isString(v))
        .validate("body.duration", (v) => _.isUndefined(v) || _.isString(v) || _.isNumber(v))
        .validate("body.fps", (v) => _.isUndefined(v) || _.isString(v) || _.isNumber(v))
        .validate("body.audio", (v) => _.isUndefined(v) || _.isString(v) || _.isNumber(v))
        .validate("body.watermark", (v) => _.isUndefined(v) || _.isString(v) || _.isNumber(v))
        .validate("body.image_url", (v) => _.isUndefined(v) || _.isString(v))

      const token = resolveRefreshToken(request.headers.authorization);

      const body = request.body || {};

      const {
        model = "cogvideox",
        conversation_id: convId = "",
        prompt,
        image_url: imageUrlLegacy,
        ratio = "1:1",
        duration: durationParam,
        fps: fpsParam,
        audio: audioParam,
        watermark: watermarkParam,
      } = body;

      const normalizePath = (val: string): string => {
        if (!val) return '';
        val = val.trim();
        val = val.replace(/^@file:\/\//i, '');
        val = val.replace(/^file:\/\//i, '');
        return val;
      };

      let imageList: string[] = [];

      const rawImages = body.images;
      if (Array.isArray(rawImages)) {
        imageList = rawImages.map((item) => {
          if (typeof item === 'string') return normalizePath(item);
          if (item && item.filepath) return item.filepath;
          return '';
        }).filter(Boolean);
      } else if (typeof rawImages === 'string' && rawImages) {
        rawImages.split(',').map((s) => normalizePath(s)).filter(Boolean).forEach((s) => imageList.push(s));
      }

      if (imageUrlLegacy) {
        imageList.push(normalizePath(imageUrlLegacy));
      }

      if (imageList.length === 0 && request.files) {
        const files = Array.isArray(request.files) ? request.files : Object.values(request.files).flat();
        for (const file of files) {
          if (file && (file as any).filepath) {
            imageList.push((file as any).filepath);
          }
        }
      }

      imageList = imageList.filter(Boolean);

      if (imageList.length === 0) {
        throw new APIException(EX.API_REQUEST_PARAMS_INVALID, '缺少图片来源，请提供 images 或 image_url');
      }

      const ratioConfig = RATIO_MAP[ratio] || RATIO_MAP["1:1"];
      const finalDuration = durationParam !== undefined && durationParam !== ""
        ? (typeof durationParam === "number" ? durationParam : (DURATION_MAP[durationParam] ?? 1))
        : 1;
      const finalFps = fpsParam !== undefined && fpsParam !== ""
        ? Number(fpsParam)
        : 0;
      const finalAudio = audioParam !== undefined && audioParam !== ""
        ? Number(audioParam) ? 1 : 0
        : 0;
      const finalWatermark = watermarkParam !== undefined && watermarkParam !== ""
        ? Number(watermarkParam) ? 1 : 0
        : 1;

      logger.info('收到视频生成请求:', {
        prompt: prompt.substring(0, 50) + '...',
        model,
        images: imageList,
        ratio,
        duration: finalDuration,
        fps: finalFps,
        audio: finalAudio,
        watermark: finalWatermark,
      });

      const options = {
        imageUrl: imageList.length === 1 ? imageList[0] : '',
        labelWatermark: finalWatermark,
        options: {
          generationPattern: 1,
          resolution: 2,
          fps: finalFps,
          duration: finalDuration,
          ratioWidth: ratioConfig.width,
          ratioHeight: ratioConfig.height,
          generationAiAudio: finalAudio,
          activityType: 0,
          generationType: "",
          sourceList: imageList,
        },
      };

      const data = await chat.generateVideos(
        model,
        prompt,
        token,
        options,
        convId
      );

      const chatId = data.length > 0 ? data[0].chat_id : null;

      return {
        created: util.unixTimestamp(),
        chat_id: chatId,
        data,
      };
    },
  },

};
