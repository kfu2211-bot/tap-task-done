const fs=require('node:fs'),vm=require('node:vm');
function catalog(){
 const source=fs.readFileSync('wwwroot/js/landing-help.js','utf8');
 const base=source.slice(source.indexOf('const taskHelpAnswers ='),source.indexOf('const sensitiveHelpInput ='));
 const overrides=source.slice(source.indexOf('// Keep guidance aligned'),source.indexOf('const followUp ='));
 const context={};vm.createContext(context);
 vm.runInContext(base+'\n'+overrides+`\nthis.catalog=Object.fromEntries([
 ...Object.entries(english).filter(([k])=>k!=='fallback').map(([k,text])=>[k,{text}]),
 ...Object.entries(specificAnswers).map(([k,v])=>[k,{text:v[0]}]),
 ...Object.entries(appGuides).map(([k,v])=>[k,{text:v[0]}])]);`,context);
 return JSON.parse(JSON.stringify(context.catalog));
}
if(require.main===module){fs.writeFileSync('Data/task-help-guides.json',JSON.stringify(catalog(),null,2)+'\n');console.log('Updated trusted Task Help guide catalog.');}
module.exports=catalog;
