import type {Metadata} from 'next';
import {Shell} from '../shell';
import {getActor} from '../../lib/server/auth.mjs';
import {localNext} from '../../lib/server/auth-credentials.mjs';
import {query} from '../../lib/server/db.mjs';
import {AccountForm} from './account-form';
import './account.css';

export const metadata:Metadata={title:'我的账户',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';

export default async function AccountPage({searchParams}:{searchParams:Promise<{next?:string|string[]}>}){
 const params=await searchParams;
 const actor=await getActor();
 const nextPath=localNext(params.next);
 // Navigational hint only: all host operations still check membership on the server.
 const membership=actor?await query(
   'SELECT 1 FROM kitchen_members m JOIN kitchens k ON k.id=m.kitchen_id WHERE m.user_id=$1 AND k.is_demo=false LIMIT 1',
   [actor.id]):null;
 return <Shell current="account"><div className="account-page">
   <h1>我的账户</h1>
   <AccountForm actor={actor} nextPath={nextPath} hasExplicitNext={nextPath!=='/account'}
     hasKitchen={Boolean(membership?.rows.length)}/>
 </div></Shell>;
}
