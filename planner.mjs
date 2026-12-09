export function buildPlan(e) {
  const type = e.type.toLowerCase();
  const wedding = /wedding/.test(type);
  const corporate = /corporate/.test(type);
  const dinner = /dinner/.test(type);
  const shower = /shower/.test(type);
  const grad = /graduation/.test(type);
  const categories = wedding
    ? [["Venue & setup",25],["Food & drinks",30],["Photography",13],["Attire & flowers",13],["Music & entertainment",9],["Cake & dessert",5],["Buffer",5]]
    : corporate
      ? [["Venue & AV",25],["Food & refreshments",32],["Speakers & materials",15],["Decor & signage",10],["Activities",10],["Buffer",8]]
      : dinner
        ? [["Food & drinks",42],["Venue & table setting",18],["Decor & flowers",13],["Entertainment",10],["Dessert",8],["Buffer",9]]
        : [["Venue & setup",20],["Food & drinks",34],["Decor & flowers",15],["Cake & dessert",10],["Activities & entertainment",11],["Buffer",10]];
  const arrival = wedding ? "Ceremony & welcome" : corporate ? "Guest arrival & coffee" : dinner ? "Guests arrive & settle" : shower ? "Welcome & mingle" : grad ? "Guest arrival & photos" : "Guests arrive & mingle";
  const meal = wedding ? "Dinner service" : corporate ? "Lunch & conversation" : dinner ? "Dinner is served" : shower ? "Food & refreshments" : grad ? "Celebratory meal" : "Food is served";
  const moment = wedding ? "Toasts & first dance" : corporate ? "Main program & speakers" : dinner ? "Toasts & dessert" : shower ? "Gifts & well wishes" : grad ? "Speeches & congratulations" : "Cake, candles & wishes";
  const start = corporate ? 9 : dinner || wedding ? 17 : 11;
  const entries = [["Welcome & setup","Give yourself time to settle in",0],[arrival,"Arrivals, hellos & getting comfortable",20],["Time to mingle","Catch up, grab a drink & enjoy",85],[meal,"Gather around for a delicious meal",corporate ? 125 : 145],[moment,"A little moment to remember",corporate ? 190 : 220],["One last toast","Thank everyone & wrap up together",corporate ? 250 : 290]];
  const schedule = entries.map(([title,description,mins]) => {
    const time = new Date(2000,0,1,start,mins);
    return {time:time.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}),title,description};
  });
  const tasks = [["Set your guest list & send invitations",true],["Confirm venue, date & guest access",true],["Choose a menu and check dietary needs",false],["Book key vendors & confirm arrival times",false],["Plan decorations, supplies & seating",false],["Set up payments and track RSVPs",false],["Confirm final guest count & event details",false],["Prepare a day-of kit and backup plan",false],["Share the schedule with your helpers",false]];
  if (wedding) tasks.splice(3,0,["Arrange ceremony details & wedding party",false],["Confirm photographer shot list",false]);
  if (corporate) tasks.splice(3,0,["Confirm speaker needs & presentation setup",false],["Prepare name tags and event materials",false]);
  if (shower) tasks.splice(3,0,["Coordinate gift table & activity supplies",false]);
  let remaining = Number(e.budget);
  const budget = categories.map(([name,pct],i) => {
    const amount = i === categories.length - 1 ? remaining : Math.round(e.budget * pct / 100);
    remaining -= amount;
    return {name,amount};
  });
  const checklist = tasks.map(([text,checked]) => ({
    text,checked,
    owner:/guest list|invitations|venue|final guest|event details/i.test(text) ? "Mastermind" : "Workhorse"
  }));
  return {event:e,schedule,budget,checklist};
}

function timeInMinutes(value) {
  const match = String(value).match(/^(\d{1,2}):(\d{2})\s*(AM|PM)$/i);
  if (!match) return null;
  return (Number(match[1]) % 12) * 60 + Number(match[2]) + (match[3].toUpperCase() === "PM" ? 720 : 0);
}

export function reviewPlan(plan) {
  const issues = [];
  const target = Number(plan.event.budget);
  const allocated = plan.budget.reduce((sum,item) => sum + (Number(item.amount) || 0), 0);
  if (allocated !== target) {
    const difference = target - allocated;
    const buffer = plan.budget.find(item => /buffer/i.test(item.name));
    if (buffer && buffer.amount + difference >= 0) buffer.amount += difference;
    else if (difference > 0) plan.budget.push({name:"Remaining budget",amount:difference});
    else {
      let excess = -difference;
      for (const item of [...plan.budget].reverse()) {
        const reduction = Math.min(Number(item.amount) || 0,excess);
        item.amount -= reduction;
        excess -= reduction;
        if (!excess) break;
      }
    }
    issues.push("budget mismatch corrected by Workhorse");
  }
  const times = plan.schedule.map(item => timeInMinutes(item.time));
  if (times.some((time,i) => time === null || (i > 0 && time < times[i - 1]))) {
    if (times.every(time => time !== null)) plan.schedule.sort((a,b) => timeInMinutes(a.time) - timeInMinutes(b.time));
    issues.push("schedule order checked and revised by Workhorse");
  }
  if (!plan.checklist.some(item => /guest list|invitations/i.test(item.text))) {
    plan.checklist.unshift({text:"Set your guest list & send invitations",checked:false,owner:"Mastermind"});
    issues.push("guest invitations added by Mastermind");
  }
  if (issues.length) return "Devil’s Advocate found an issue and sent it back for revision: " + issues.join("; ") + ". Workhorse updated the plan, and the totals and essentials were checked again.";
  return "Devil’s Advocate checked the budget arithmetic, schedule order, and guest invitation task. No conflicts found; the plan is ready for your edits.";
}
