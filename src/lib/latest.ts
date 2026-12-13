// A slower, older response must never restore content after a newer permission update.
export class LatestResult<T> {
  private generation=0;
  invalidate(){this.generation++;}
  async run(load:()=>Promise<T>,commit:(value:T)=>void):Promise<boolean>{
    const request=++this.generation;
    try{const value=await load();if(request!==this.generation)return false;commit(value);return true;}
    catch(error){if(request!==this.generation)return false;throw error;}
  }
}
