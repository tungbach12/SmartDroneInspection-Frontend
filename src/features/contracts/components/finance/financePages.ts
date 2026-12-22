// The API repeats contract deposits and pending items on each page. Only append occurrences.
export async function completeHistory<T extends {content:unknown[];totalElements:number}>(load:(page:number)=>Promise<T>):Promise<T>{
  const first=await load(0);
  const content=[...first.content];
  for(let page=1; content.length<first.totalElements;page++){
    const next=await load(page);
    if(!next.content.length || next.totalElements!==first.totalElements) throw new Error('Finance history changed. Refresh and try again.');
    content.push(...next.content);
  }
  return {...first,content};
}
