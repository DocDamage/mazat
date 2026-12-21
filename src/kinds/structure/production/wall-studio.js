import {WALL_FAMILIES,WALL_SIZES,WALL_FORMS,wallSelection} from './wall-catalog.js';
export function mountWallStudio(root,{preview,exportKit,report}){
 const field=(label,values)=>{const labelEl=document.createElement('label'),select=document.createElement('select');labelEl.textContent=label+' ';labelEl.append(select);root.append(labelEl);for(const [id,name] of values)select.add(new Option(name,id));return select};
 const family=field('Wall material',Object.keys(WALL_FAMILIES).map(id=>[id,id.replaceAll('_',' ')]));
 const style=field('Wall finish',[]),size=field('Wall size',Object.entries(WALL_SIZES).map(([id,d])=>[id,id+' · '+d.join(' × ')+' m']));
 const form=field('Wall opening',WALL_FORMS.map(id=>[id,id]));
 const selected=()=>wallSelection(family.value,style.value,size.value,form.value);
 function setStyles(){style.replaceChildren();for(const [id,s] of Object.entries(WALL_FAMILIES[family.value].styles))style.add(new Option(s[0],id))}
 setStyles();family.onchange=setStyles;size.value='standard';
 const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;root.append(b);b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{await fn(selected())}catch(e){report(e.message)}finally{b.disabled=false}}};
 button('Preview wall destruction',preview);button('Export selected wall kit',exportKit);
}
