const {DatabaseSync}=require('node:sqlite');
const {isAbsolute}=require('node:path');
const {deserialize}=require('node:v8');
const {loadPublicCatalog,projectPublicDeal}=require('./public-catalog.cjs');
const {validateToolInput}=require('./agent-tool-schema.cjs');

function main(path,ids){
  if(!path||!isAbsolute(path)||ids.length<1||ids.length>64||
    ids.some(dealId=>!validateToolInput('get_quote_and_proof',{dealId})))throw Error();
  const db=new DatabaseSync(path,{readOnly:true});
  try{
    const get=db.prepare('SELECT payload FROM proved_deals WHERE id=?');
    const catalog=ids.map(id=>{
      const row=get.get(id);
      if(!row)throw Error();
      const deal=deserialize(row.payload);
      if(deal.id!==id)throw Error();
      return projectPublicDeal(deal);
    });
    loadPublicCatalog(catalog);
    console.log(JSON.stringify(catalog,null,2));
  }finally{db.close();}
}

try{main(process.argv[2],process.argv.slice(3));}
catch{
  console.error('Export failed. Supply an absolute trusted deal-store path followed by explicit, valid deal IDs.');
  process.exitCode=1;
}
