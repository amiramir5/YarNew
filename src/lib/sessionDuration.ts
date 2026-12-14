export function editedDuration(minutes:number,original?:number){
  if(original && original>0 && minutes===Math.max(1,Math.round(original/60))) return original;
  return minutes*60;
}
