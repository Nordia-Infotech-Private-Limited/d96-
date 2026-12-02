/* Nordia Stall D96: the Foundry Loss Check questions, shared by check.html and result.html.
   Each question: [number, question, problem shown when not answered "A", how KLAR-DI fixes it] */
window.NORDIA_TOPICS = [
 ["Where your money goes", [
  [1, "Do you know your <strong>actual cost per kg</strong> of good casting, broken into metal, power, labour and rework?", "Your actual cost per kg is not known", "We show your cost per kg, split into metal, power, labour and rework"],
  [2, "Do you know which <strong>grade, product or customer</strong> gives you profit, and which ones run at a loss?", "You can't see which products or customers lose money", "We show profit and loss by grade, product and customer"]]],
 ["Loss inside the process", [
  [3, "Do you know how much time metal or castings <strong>wait between steps</strong> (furnace to pouring, knockout to heat treatment, fettling to inspection)?", "Time lost waiting between process steps is not measured", "We track waiting time between every step, furnace to dispatch"],
  [4, "When material waits and cools, do you know how much <strong>extra power</strong> you spend to bring it back up to temperature?", "Power spent reheating cooled material is hidden", "We measure reheating energy and show how to cut it"]]],
 ["Wastage", [
  [5, "Out of every 100 kg you melt, how many kg go out as <strong>good castings</strong>? How many come back to be melted again?", "Your casting yield is not measured", "We track metal melted against good castings shipped"],
  [6, "Do you know what it costs you to <strong>remelt</strong> risers, gates, test samples and rejected castings every month?", "The cost of remelting returns is not known", "We show your monthly remelting cost in rupees"]]],
 ["Power", [
  [7, "Do you know your <strong>power cost per kg</strong> of good casting, by furnace and by product?", "Power cost per kg is not known", "We show power cost per kg by furnace and product"],
  [8, "Do you pay <strong>penalties or peak charges</strong> on your power bill? Do you know which activity causes them?", "The cause of power penalties is not known", "We find what causes peak charges and how to avoid them"]]],
 ["Proof and action", [
  [9, "If a buyer or bank asked you to <strong>prove</strong> your process is efficient, what report would you show?", "No report proves your efficiency to buyers or banks", "We give you ready reports that prove your efficiency"],
  [10, "If you could fix <strong>only one loss</strong> this year, do you know which one gives the biggest saving, and how much?", "Your biggest saving is not identified", "We rank your losses by the saving in rupees"]]]
];
window.NORDIA_OPTS = [["A", "I know, with numbers or a report"], ["B", "I have a rough idea"], ["C", "I don't know"]];
window.NORDIA_EVENT = {
  name: "Products of PSG Products",
  dates: "9 to 13 December 2026",
  venue: "CODISSIA Trade Fair Complex, GV Fair Grounds, Coimbatore",
  stall: "D96",
  map: "https://www.google.com/maps/search/?api=1&query=CODISSIA+Trade+Fair+Complex+Coimbatore"
};