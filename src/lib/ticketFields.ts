export type TicketQuestion = {label:string; type:string; required:boolean};
export const perStep = 4;

export function ticketFields(questions:TicketQuestion[]) {
  const safe = questions.map((q,i) => ({
    name: "q"+i, label: q.label?.trim() || "Question "+(i+1),
    type: ["text","email","tel","date","file"].includes(q.type) ? q.type : "text",
    required: q.required
  }));
  return [{name:"name",label:"Full name",type:"text",required:true}, ...safe];
}

export function ticketProblem(field:TicketQuestion, value:FormDataEntryValue|null, malformed=false) {
  if (field.type==="file") {
    if (!value || typeof value==="string" || !value.name) return field.required ? "Choose a file." : "";
    if (!value.size) return "This file is empty. Choose a different file.";
    if (value.size>5*1024*1024) return "Choose a file up to 5 MB.";
    if (!/\.(pdf|jpe?g|png)$/i.test(value.name) ||
        (value.type && !["application/pdf","image/jpeg","image/png"].includes(value.type)))
      return "Choose a PDF, JPG or PNG file.";
    return "";
  }
  if (malformed) return field.type==="email" ? "Enter a complete email address, like name@example.com."
    : field.type==="date" ? "Enter a valid date." : "Check this answer.";
  return field.required && !(typeof value==="string" && value.trim()) ? "Fill in this field." : "";
}
