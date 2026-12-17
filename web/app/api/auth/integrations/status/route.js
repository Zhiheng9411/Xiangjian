import {integrationStatus} from '../../../../../lib/server/providers/auth-integrations';
export const runtime='nodejs';
export const dynamic='force-dynamic';
// Wiring deferred; none of these endpoints authenticates or sends traffic to any provider.
export function GET(){return Response.json(integrationStatus(),{headers:{'Cache-Control':'no-store'}});}
