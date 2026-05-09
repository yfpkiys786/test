import _ from 'lodash';

import Request from '@/lib/request/Request.ts';
import Response from '@/lib/response/Response.ts';
import chat from '@/api/controllers/chat.ts';
import { resolveRefreshToken } from '@/api/auth.ts';

export default {

    prefix: '/v1/chat',

    post: {

        '/completions': async (request: Request) => {
            request
                .validate('body.conversation_id', v => _.isUndefined(v) || _.isString(v))
                .validate('body.messages', _.isArray)
            const token = resolveRefreshToken(request.headers.authorization);
            const { model, conversation_id: convId, messages, stream } = request.body;

            if (stream) {
                const stream = await chat.createCompletionStream(messages, token, model, convId);
                return new Response(stream, {
                    type: "text/event-stream"
                });
            }
            else
                return await chat.createCompletion(messages, token, model, convId);
        }

    }

}