const ren = document.getElementById('welcome-ren');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const clamp = (value,limit) => Math.max(-limit, Math.min(limit,value));
let frame;
function reset() {
  cancelAnimationFrame(frame);
  frame=undefined;
  ren.style.removeProperty('--gaze-x');
  ren.style.removeProperty('--gaze-y');
}
window.addEventListener('pointermove',event=>{
  if(motion.matches || event.pointerType!=='mouse') return;
  cancelAnimationFrame(frame);
  frame=requestAnimationFrame(()=>{
    const box=ren.getBoundingClientRect();
    const x=clamp((event.clientX-box.x-box.width/2)/32,5);
    const y=clamp((event.clientY-box.y-box.height/2)/32,4);
    ren.style.setProperty('--gaze-x',x.toFixed(1)+'px');
    ren.style.setProperty('--gaze-y',y.toFixed(1)+'px');
  });
},{passive:true});
document.documentElement.addEventListener('pointerleave',reset);
window.addEventListener('blur',reset);
motion.addEventListener('change',reset);

const message = document.getElementById('welcome-ren-message');
const greetings = [
  'Ready for your huddle? I can help draft it.',
  'Compare all three teams in Manager View.',
  'Your daily chest is in Ren’s Quest Hub.',
  'Have a great shift. I’m here if you need me!',
];
let greetingIndex = 0;
let greetingTimer;
function scheduleGreeting() {
  clearTimeout(greetingTimer);
  if(document.hidden || motion.matches || greetingIndex >= greetings.length) return;
  greetingTimer = setTimeout(() => {
    message.textContent = greetings[greetingIndex++];
    scheduleGreeting();
  },10000);
}
document.addEventListener('visibilitychange',scheduleGreeting);
scheduleGreeting();
