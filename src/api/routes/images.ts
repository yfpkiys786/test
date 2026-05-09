import _ from "lodash";

import Request from "@/lib/request/Request.ts";
import chat from "@/api/controllers/chat.ts";
import util from "@/lib/util.ts";
import { resolveRefreshToken } from "@/api/auth.ts";

export default {
  prefix: "/v1/images",

  post: {
    "/generations": async (request: Request) => {
      request
        .validate("body.prompt", _.isString);
      const token = resolveRefreshToken(request.headers.authorization);
      const prompt = request.body.prompt;
      const responseFormat = _.defaultTo(request.body.response_format, "url");
      const removeWatermark = _.defaultTo(request.body.remove_watermark, true);
      const aspectRatio = _.defaultTo(request.body.aspect_ratio, "3:4");
      const assistantId = /^[a-z0-9]{24,}$/.test(request.body.model) ? request.body.model : "65a232c082ff90a2ad2f15e2"
      const imageUrls = await chat.generateImages(assistantId, prompt, token, 0, removeWatermark, aspectRatio);
      let data = [];
      if (responseFormat == "b64_json") {
        data = (
          await Promise.all(imageUrls.map((url) => util.fetchFileBASE64(url)))
        ).map((b64) => ({ b64_json: b64 }));
      } else {
        data = imageUrls.map((url) => ({
          url,
        }));
      }
      return {
        created: util.unixTimestamp(),
        data,
      };
    },
  },
};
