(function(){
  var d=document,h=d.documentElement;
  h.classList.add('js');
  var tb=d.querySelector('.topbar');
  function onScroll(){tb&&tb.classList.toggle('scrolled',window.scrollY>8)}
  onScroll();window.addEventListener('scroll',onScroll,{passive:true});
  var t=d.querySelector('.theme-toggle');
  if(t)t.addEventListener('click',function(){
    var n=h.dataset.theme==='dark'?'light':'dark';h.dataset.theme=n;
    try{localStorage.setItem('sl_theme',n)}catch(e){}
  });
  var els=d.querySelectorAll('.rv,.feat,.split>*,.who>div,.also>div');
  if(!('IntersectionObserver' in window)){els.forEach(function(e){e.classList.add('in')});return}
  var io=new IntersectionObserver(function(es){es.forEach(function(e){if(e.isIntersecting){e.target.classList.add('in');io.unobserve(e.target)}})},{threshold:.12,rootMargin:'0px 0px -40px 0px'});
  els.forEach(function(e,i){e.style.transitionDelay=(i%4)*60+'ms';io.observe(e)});
})();
