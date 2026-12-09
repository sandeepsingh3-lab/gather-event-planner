import {buildPlan,reviewPlan} from "./planner.mjs";
"use strict";
const $=s=>document.querySelector(s),form=$("#event-form"),dateInput=$("#date");
const localToday=new Date();localToday.setMinutes(localToday.getMinutes()-localToday.getTimezoneOffset());dateInput.min=localToday.toISOString().slice(0,10);
function futureDate(){const d=new Date();d.setDate(d.getDate()+60);d.setMinutes(d.getMinutes()-d.getTimezoneOffset());return d.toISOString().slice(0,10)}
dateInput.value=futureDate();
let plan=null,workTimer=null,toastTimer=null;
const money=n=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(Number(n)||0);
const safe=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
function dateLabel(v){return new Date(v+"T12:00:00").toLocaleDateString("en-US",{weekday:"long",month:"long",day:"numeric",year:"numeric"})}
function render(){
 if(!plan)return;
 $("#title").innerHTML="Your "+safe(plan.event.type.toLowerCase())+", <em>in good hands.</em>";
 $("#summary").textContent=dateLabel(plan.event.date)+" · "+plan.event.guests+" guests · "+money(plan.event.budget)+" total budget";
 $("#schedule-list").innerHTML=plan.schedule.map(x=>'<div class="schedule-item"><span class="schedule-time">'+safe(x.time)+'</span><span class="timeline"></span><div class="schedule-detail"><b>'+safe(x.title)+'</b><span>'+safe(x.description)+'</span></div></div>').join("");
 const cap=+plan.event.budget,total=plan.budget.reduce((a,x)=>a+(+x.amount||0),0);
 $("#budget-list").innerHTML='<div class="budget-lines">'+plan.budget.map(x=>'<div class="budget-line"><span class="budget-category">'+safe(x.name)+'</span><span class="budget-amount">'+money(x.amount)+'</span><div class="budget-track"><span style="width:'+Math.min(100,cap?x.amount/cap*100:0)+'%"></span></div></div>').join("")+'</div>';
 $("#budget-total").textContent=money(total);$("#budget-total").style.color=total>cap?"#ae5946":"";
 $("#budget-note").className="budget-note"+(total>cap?" over":"");$("#budget-note").textContent=total>cap?"Over budget by "+money(total-cap)+". Adjust allocations to bring it back in line.":money(cap-total)+" left for flexibility. Totals checked.";
 $("#checklist-list").innerHTML='<div class="check-lines">'+plan.checklist.map((x,i)=>'<div class="check-item'+(x.checked?" done":"")+'"><input type="checkbox" id="task-'+i+'" data-check="'+i+'" '+(x.checked?"checked":"")+'><label for="task-'+i+'">'+safe(x.text)+'</label><small class="task-assignee">'+safe(x.owner)+'</small></div>').join("")+'</div>';progress()
}
function progress(){const n=plan.checklist.length,done=plan.checklist.filter(x=>x.checked).length;$("#progress").style.width=(n?done/n*100:0)+"%";$("#progress-label").textContent=done+" of "+n+" done"}
function runWorkflow(){
 const steps=[...document.querySelectorAll(".step")],status=$("#status"),review=$("#review"),msgs=["Breaking the celebration into doable pieces…","Putting together your schedule, budget & checklist…","Checking totals, timing & missing details…"];
 clearTimeout(workTimer);review.classList.add("hidden");steps.forEach((x,i)=>{x.classList.remove("active","done");x.querySelector("em").textContent=["Ready to map out the moving pieces.","Schedule, budget & checklist.","Check timing, costs & missing details."][i]});
 status.textContent="● TEAM IS WORKING";let i=0;
 function next(){if(i){steps[i-1].classList.remove("active");steps[i-1].classList.add("done")}if(i<3){steps[i].classList.add("active");steps[i].querySelector("em").textContent=msgs[i];workTimer=setTimeout(()=>{i++;next()},650)}else{status.textContent="● PLAN REVIEWED";review.textContent=reviewPlan(plan);review.classList.remove("hidden");render()}}next()
}
function toast(message){const node=$("#toast");node.textContent=message;node.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(()=>node.classList.remove("show"),2100)}
form.addEventListener("submit",ev=>{ev.preventDefault();const date=dateInput.value,guests=Number($("#guests").value),budget=Number($("#budget").value),error=$("#error");error.textContent="";
 if(!date||date<dateInput.min){error.textContent="Choose a date from today onward.";return}
 if(!Number.isInteger(guests)||guests<1||guests>10000){error.textContent="Guest count must be between 1 and 10,000.";return}
 if(!Number.isFinite(budget)||budget<1){error.textContent="Enter a budget greater than zero.";return}
 plan=buildPlan({type:$("#type").value,date:date,guests:guests,budget:budget});$("#results").classList.remove("hidden");render();runWorkflow();$("#results").scrollIntoView({behavior:"smooth",block:"start"})
});
$("#edit-inputs").addEventListener("click",()=>{$("#type").value=plan.event.type;dateInput.value=plan.event.date;$("#guests").value=plan.event.guests;$("#budget").value=plan.event.budget;$("#results").classList.add("hidden");window.scrollTo({top:0,behavior:"smooth"})});
$("#reset").addEventListener("click",()=>{clearTimeout(workTimer);plan=null;form.reset();dateInput.value=futureDate();$("#error").textContent="";$("#results").classList.add("hidden");window.scrollTo({top:0,behavior:"smooth"})});
document.addEventListener("change",ev=>{if(ev.target.matches("[data-check]")){plan.checklist[Number(ev.target.dataset.check)].checked=ev.target.checked;ev.target.closest(".check-item").classList.toggle("done",ev.target.checked);progress()}});
document.addEventListener("click",ev=>{
 const add=ev.target.closest("[data-add]");if(add){const key=add.dataset.add,labels={schedule:"moment",budget:"category",checklist:"task"},value=prompt("Add a "+labels[key]+":");if(!value||!value.trim())return;
 if(key==="schedule")plan.schedule.push({time:"Add time",title:value.trim(),description:"Edit to add more detail"});
 if(key==="budget")plan.budget.push({name:value.trim(),amount:0});
 if(key==="checklist")plan.checklist.push({text:value.trim(),checked:false});
 render();toast(labels[key].charAt(0).toUpperCase()+labels[key].slice(1)+" added.");return}
 const edit=ev.target.closest("[data-edit]");if(edit)editCard(edit.dataset.edit)
});
function editCard(key){
 const list=key==="schedule"?plan.schedule:key==="budget"?plan.budget:plan.checklist;
 if(key==="schedule"){list.forEach(x=>{const v=prompt("Edit schedule item:",x.title);if(v!==null&&v.trim())x.title=v.trim();const t=prompt("Time for "+x.title+":",x.time);if(t!==null&&t.trim())x.time=t.trim()})}
 else if(key==="budget"){list.forEach(x=>{const n=prompt("Category name:",x.name);if(n!==null&&n.trim())x.name=n.trim();const amount=prompt("Amount for "+x.name+":",x.amount);if(amount!==null&&Number.isFinite(+amount)&&+amount>=0)x.amount=+amount})}
 else{list.forEach(x=>{const v=prompt("Checklist item:",x.text);if(v!==null&&v.trim())x.text=v.trim()})}
 render();toast(key.charAt(0).toUpperCase()+key.slice(1)+" updated.")
}
$("#download").addEventListener("click",()=>{const total=plan.budget.reduce((a,x)=>a+(+x.amount||0),0),rows=["GATHER — "+plan.event.type,dateLabel(plan.event.date),plan.event.guests+" guests · "+money(plan.event.budget)+" budget","","SCHEDULE"].concat(plan.schedule.map(x=>x.time+"  "+x.title+" — "+x.description),["","BUDGET"],plan.budget.map(x=>x.name+": "+money(x.amount)),["Total: "+money(total),"","CHECKLIST"],plan.checklist.map(x=>(x.checked?"[x]":"[ ]")+" "+x.text));const blob=new Blob([rows.join("\n")],{type:"text/plain"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="gather-"+plan.event.type.toLowerCase().replace(/[^a-z0-9]+/g,"-")+"-plan.txt";a.click();URL.revokeObjectURL(a.href);toast("Your plan is saved.")});
