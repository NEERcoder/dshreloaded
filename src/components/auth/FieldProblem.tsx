import {useState, type FormEvent} from "react";

export function useFieldProblem() {
  const [issue,setIssue] = useState<{field:string;message:string}>();
  const clear=()=>setIssue(undefined);
  const clearInput=(event: FormEvent<HTMLFormElement>)=>{
    if (event.target instanceof HTMLElement && event.target.id === issue?.field) clear();
  };
  const report=(field:string,message:string)=>{
    setIssue({field,message});
    requestAnimationFrame(()=>document.getElementById(field)?.focus());
  };
  const forField=(field:string)=>issue?.field===field ? issue.message : undefined;
  return {report,clear,clearInput,forField};
}

export function fieldHelp(id:string,problem?:string,help?:string) {
  return {
    "aria-invalid":problem ? true : undefined,
    "aria-describedby":[problem && id+"-error",help && id+"-hint"].filter(Boolean).join(" ") || undefined,
  };
}

export default function FieldProblem({id,problem}:{id:string;problem?:string}) {
  return problem ? <p id={id+"-error"} role="alert" className="field-problem">{problem}</p> : null;
}
