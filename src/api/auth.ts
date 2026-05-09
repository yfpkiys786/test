import _ from "lodash";
import environment from "@/lib/environment.ts";
import APIException from "@/lib/exceptions/APIException.ts";
import EX from "@/api/consts/exceptions.ts";

export function resolveRefreshToken(authorization: string): string {
    const provided = (authorization || "").replace("Bearer ", "").trim();

    if (environment.apiKey) {
        if (!provided || provided !== environment.apiKey) {
            throw new APIException(EX.API_TOKEN_EXPIRES, "API Key无效");
        }
        if (environment.chatglmRefreshToken) {
            return environment.chatglmRefreshToken;
        }
        throw new APIException(
            EX.API_REQUEST_PARAMS_INVALID,
            "服务端未配置CHATGLM_REFRESH_TOKEN"
        );
    }

    if (environment.chatglmRefreshToken) {
        return environment.chatglmRefreshToken;
    }

    if (!provided) {
        throw new APIException(
            EX.API_REQUEST_PARAMS_INVALID,
            "缺少Authorization头或API_KEY未配置"
        );
    }

    return provided;
}
