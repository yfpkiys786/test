import _ from 'lodash';

import Request from '@/lib/request/Request.ts';
import Response from '@/lib/response/Response.ts';
import chat from '@/api/controllers/chat.ts';
import { resolveRefreshToken } from '@/api/auth.ts';
import logger from '@/lib/logger.ts';

export default {

    prefix: '/token',

    post: {

        '/check': async (request: Request) => {
            const token = resolveRefreshToken(request.headers.authorization);
            const live = await chat.getTokenLiveStatus(token);
            return {
                live
            }
        }

    }

}