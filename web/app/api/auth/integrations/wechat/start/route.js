import {unavailable} from '../../../../../../lib/server/providers/auth-integrations';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// Wiring deferred; none of these endpoints authenticates or sends traffic to any provider.
export function POST(){return unavailable('wechat_start');}
