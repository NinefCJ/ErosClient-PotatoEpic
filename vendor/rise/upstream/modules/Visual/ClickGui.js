function drawClickGui(dt){
  const cg=getMod('ClickGui');
  if(cg) cg.on=S.open;
  if(typeof drawRise==='function') drawRise();
}

register({
  name:"ClickGui",
  desc:"Displays a GUI that allows you to toggle modules and edit their settings",
  cat:"Visual",
  nm:{l:"clickgui",ls:"click gui",n:"ClickGui",ns:"Click Gui"},
  alias:["Click GUI","Gui","Menu"],
  disp:"",
  settings:[],
  key:"ShiftRight",
  renderOrder:0,
  onRender:drawClickGui,
  onEnable(){}
});
