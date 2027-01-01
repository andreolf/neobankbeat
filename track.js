/* Shared click and funnel events, loaded by every page. No personal data: no
   emails, no typed text. Google Analytics already records outbound links by
   itself (event "click"), so nothing here repeats that. The bot guard in each
   page's head still applies: a visit it skips sends none of this.

   real_visit          once per session: a person moved, typed or scrolled, and stayed 10s
   signup_view         a newsletter form came on screen (pairs with subscribe)
   partner_click       a link to /partner/, with where on the page it was
   partner_start       first field touched on the partner form (pairs with partner_sent)
   partner_email_click the partner email address was clicked
   sponsor_view/click  anything marked data-sponsor="name"

   Read them with: node tests/traffic.mjs --clicks                          */
(function(){
  if(window.__nbTrack)return;window.__nbTrack=1;
  window.nbevt=window.nbevt||function(n,d){
    try{window.va&&va('event',{name:n,data:d||{}})}catch(_){}
    try{gtag('event',n,d||{})}catch(_){}
  };
  /* views go to Google Analytics only: they are frequent, and only a rate needs them */
  function view(n,d){try{gtag('event',n,d||{})}catch(_){}}
  function place(el){return el.closest('header,.navdrawer')?'menu':el.closest('footer')?'footer':'page'}

  document.addEventListener('click',function(e){
    var t=e.target.closest?e.target:null;if(!t)return;
    var s=t.closest('[data-sponsor]');
    if(s&&t.closest('a'))nbevt('sponsor_click',{sponsor:s.getAttribute('data-sponsor'),place:place(s)});
    var a=t.closest('a[href]');if(!a)return;
    var h=a.getAttribute('href');
    if(/^mailto:neobanks@/i.test(h))nbevt('partner_email_click',{place:place(a)});
    else if(/^(https:\/\/www\.neobankbeat\.com)?\/partner\//.test(h))nbevt('partner_click',{place:place(a)});
  },true);

  var form=document.getElementById('pform');
  if(form)form.addEventListener('focusin',function f(){form.removeEventListener('focusin',f);nbevt('partner_start',{})});

  if('IntersectionObserver' in window){
    var seen={},io=new IntersectionObserver(function(es){es.forEach(function(x){
      if(!x.isIntersecting)return;io.unobserve(x.target);
      var sp=x.target.getAttribute('data-sponsor');
      if(sp)view('sponsor_view',{sponsor:sp,place:place(x.target)});
      else if(!seen.f){seen.f=1;view('signup_view',{place:place(x.target)})}
    })},{threshold:.5});
    document.querySelectorAll('form.nbform,form.subform,#ssembed,[data-sponsor]').forEach(function(n){io.observe(n)});
  }

  var KEY='nbReal',done=false;try{done=!!sessionStorage.getItem(KEY)}catch(_){}
  if(!done&&!navigator.webdriver){
    var t0=Date.now(),evs=['pointermove','keydown','wheel','touchstart'];
    var hit=function(){
      if(done||Date.now()-t0<1e4)return;done=true;
      evs.forEach(function(n){removeEventListener(n,hit,true)});
      try{sessionStorage.setItem(KEY,'1')}catch(_){}
      view('real_visit',{});
    };
    evs.forEach(function(n){addEventListener(n,hit,{capture:true,passive:true})});
  }
})();
