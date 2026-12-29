import type {StudentProfileRecord} from "./dataAccess";
import {supabase} from "./supabase";
export type Player=StudentProfileRecord & {captain?:boolean;connected?:boolean;seeking?:boolean;requestId?:string;status?:string};
export type OwnPreview=Player & {email?:string;phone?:string};
export type OpenTeam={id:string;name:string;members:Player[];invited:boolean;pending:boolean};
export type Room={teams:OpenTeam[];members:Player[];requests:Player[];invites:Player[];candidates:Player[];locked:boolean;code?:string;seeking:boolean};
export async function roomCall<T=boolean>(c:string,op:"profile"|"read"|"browse"|"invite"|"accept"|"consent"|"create"|"seek",target?:string,value?:string):Promise<T>{
  if(!supabase)throw Error("Registration is unavailable.");
  const {data,error}=await supabase.rpc("competition_room",{c,op,target:target??null,value:value??null});
  if(error)throw Error(error.message);
  return data as T;
}
export function entryChange(){window.dispatchEvent(new Event("entry-change"));}
export async function competitionFromCode(code:string){
  if(!supabase)return null;
  const {data,error}=await supabase.rpc("find_team_by_invite_code",{p_code:code});
  if(error)throw Error(error.message);
  return data?.[0]?.competition_id as string|undefined;
}
