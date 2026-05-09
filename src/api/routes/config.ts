import _ from 'lodash';
import fs from 'fs-extra';
import path from 'path';
import yaml from 'yaml';
import Request from '@/lib/request/Request.ts';
import environment from '@/lib/environment.ts';
import APIException from '@/lib/exceptions/APIException.ts';
import EX from '@/api/consts/exceptions.ts';

const SERVICE_CONFIG_PATH = path.join(path.resolve(), 'configs/', environment.env, '/service.yml');

export default {

    prefix: '/config',

    get: {

        '/': async () => {
            return {
                chatglm_refresh_token: environment.chatglmRefreshToken || '',
                api_key: environment.apiKey || '',
                has_chatglm_token: !!environment.chatglmRefreshToken,
                has_api_key: !!environment.apiKey,
            };
        }

    },

    post: {

        '/': async (request: Request) => {
            request
                .validate('body.chatglm_refresh_token', (v) => _.isUndefined(v) || _.isString(v))
                .validate('body.api_key', (v) => _.isUndefined(v) || _.isString(v));

            const { chatglm_refresh_token, api_key } = request.body;

            if (chatglm_refresh_token !== undefined) {
                process.env.CHATGLM_REFRESH_TOKEN = chatglm_refresh_token;
                (environment as any).chatglmRefreshToken = chatglm_refresh_token || undefined;
            }
            if (api_key !== undefined) {
                process.env.API_KEY = api_key;
                (environment as any).apiKey = api_key || undefined;
            }

            return {
                success: true,
                message: '配置已更新（重启服务后失效，如需持久化请设置环境变量）',
                has_chatglm_token: !!environment.chatglmRefreshToken,
                has_api_key: !!environment.apiKey,
            };
        }

    }

}
