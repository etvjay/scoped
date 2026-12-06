const heading = document.querySelector('#replay-title');
const body = document.querySelector('#step-body');
const progressText = document.querySelector('#progress');
const back = document.querySelector('#back');
const next = document.querySelector('#next');
const restart = document.querySelector('#restart');
const timeline = document.querySelectorAll('.timeline li');
const initial = {title:heading.textContent,body:body.innerHTML};
const events = window.replayEvidence;
const steps = [
  initial,
  {title:'The exporter replaced the agent',body:`<p class="eyebrow actor">The exporter acted</p><p>The exporter removed the old agent’s authority and gave it to a replacement. Neither the signed quote nor the proof changed.</p><details><summary>Rotation evidence</summary>${events[0].body}</details>`},
  {title:'The replacement closed the same deal',body:`<p class="eyebrow actor">Settlement enforced the change</p><div class="outcomes">${events.slice(1).map(event=>`<div class="outcome"><strong>${event.title}</strong>${event.body}</div>`).join('')}</div>`}
];
let step = 0;
function show(i) {
  step = i;
  heading.textContent = steps[i].title;
  heading.tabIndex = -1;
  body.innerHTML = steps[i].body;
  progressText.textContent = `Step ${i + 1} of ${steps.length}`;
  timeline.forEach((item,index) => {
    item.classList.toggle('done', index < i);
    if (index === i) item.setAttribute('aria-current','step');
    else item.removeAttribute('aria-current');
  });
  back.disabled = i === 0;
  next.textContent = ['See agent change','Compare outcomes','View verified receipt'][i];
  heading.focus();
}
back.onclick = () => show(step - 1);
next.onclick = () => step === steps.length - 1 ? location.assign(document.querySelector('.fixed-deal a').href) : show(step + 1);
restart.onclick = () => show(0);
document.querySelector('#replay-controls').hidden = false;
