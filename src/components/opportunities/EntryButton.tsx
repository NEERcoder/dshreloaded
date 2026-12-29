import {lazy,Suspense,useState} from "react";
import {createPortal} from "react-dom";
import {progressText,type Progress} from "../../lib/competitionProgress";
import {getOpportunityById,type OpportunityRecord} from "../../lib/dataAccess";
import {useAuth} from "../../context/AuthContext";
import DialogLayer from "../DialogLayer";

const Registration=lazy(()=>import("./CompetitionRegistration"));
export type EntryStart={teamId?:string;code?:string;teamName?:string;play?:boolean};
export function EntrySheet({item,start,close}:{item:OpportunityRecord;start?:EntryStart;close:()=>void}){
  const {user}=useAuth();
  return createPortal(<Suspense fallback={<DialogLayer label="Registration" dismiss={close}>
    <div className="entry-shade"><div className="entry-panel"><p role="status">Opening registration…</p><button onClick={close}>Cancel</button></div></div>
  </DialogLayer>}><Registration key={item.id+(user?.id||"guest")} opportunity={item} start={start} close={close}/></Suspense>,document.body);
}
export default function EntryButton({item,progress,label="Register",className="",disabled,autoOpen,start,onClose}:{
  item:OpportunityRecord;progress?:Progress|null;label?:string;className?:string;disabled?:boolean;autoOpen?:boolean;start?:EntryStart;onClose?:()=>void
}){
  const [opened,set]=useState(!!autoOpen);
  const play=!!progress && /^(Play|Resume) /.test(progress);
  return <>
    <button type="button" className={"entry-trigger "+className} disabled={disabled} data-progress={progress||undefined}
      aria-haspopup="dialog" onClick={()=>set(true)}>{progress ? progressText(progress) : label}</button>
    {opened && <EntrySheet item={item} start={{play,...start}} close={()=>{set(false);onClose?.();}}/>}
  </>;
}
export function EntryById({id,progress,refresh}:{id:string;progress:Progress;refresh:()=>void}){
  const [item,setItem]=useState<OpportunityRecord|null>(null);
  const [pending,wait]=useState(false);
  const [error,fail]=useState(false);
  return <>
    <button type="button" className="entry-trigger" data-progress={progress} disabled={pending} aria-haspopup="dialog"
      onClick={async()=>{
        wait(true);fail(false);
        try{
          const listing=await getOpportunityById(id);
          if(!listing.data)fail(true);
          else setItem(listing.data);
        }catch{fail(true);}finally{wait(false);}
      }}>{pending?"Checking…":error?"Retry":progressText(progress)}</button>
    {item && <EntrySheet item={item} start={{play:/^(Play|Resume) /.test(progress)}} close={()=>{setItem(null);refresh();}}/>}
  </>;
}
