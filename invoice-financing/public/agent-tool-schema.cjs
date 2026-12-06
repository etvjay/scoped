const dealId={type:'string',pattern:'^[a-zA-Z0-9_-]{1,128}$'};
const bytes32={type:'string',pattern:'^0x[0-9a-fA-F]{64}$'};
const object=properties=>({type:'object',properties,required:Object.keys(properties),additionalProperties:false});
const schemas=Object.freeze({
  resolve_deal:object({dealId,exporterName:{type:'string',minLength:1,maxLength:253}}),
  get_quote_and_proof:object({dealId}),
  preview_close:object({dealId}),
  submit_acceptance:object({dealId,quoteDigest:bytes32,signature:object({v:{enum:[27,28]},r:bytes32,s:bytes32})}),
  get_execution_result:object({dealId})
});

function validate(schema,input){
  if(schema.type==='object'){
    return input!==null&&typeof input==='object'&&!Array.isArray(input)&&
      Object.keys(input).length===schema.required.length&&schema.required.every(key=>
        Object.hasOwn(input,key)&&validate(schema.properties[key],input[key]));
  }
  if(schema.enum)return schema.enum.includes(input);
  return typeof input==='string'&&input.length>=(schema.minLength??1)&&input.length<=(schema.maxLength??256)&&
    (!schema.pattern||new RegExp(schema.pattern).test(input));
}

const validateToolInput=(method,input)=>Object.hasOwn(schemas,method)&&validate(schemas[method],input);
module.exports={schemas,validateToolInput};
