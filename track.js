/* Shared click and funnel events, loaded by every page. No personal data: no
   emails, no typed text. Google Analytics already records outbound links by
   itself (event "click"), so nothing here repeats that. The bot guard in each
   page's head still applies: a visit it skips sends none of this.

   real_visit          once per session: a person moved, typed or scrolled, and stayed 10s
   signup_view         a newsletter form came on screen (pairs with signup_start)
   signup_start        someone clicked into Substack's form. What happens inside it
                       is not visible from here: Substack has the real count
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

  /* One-step signup. The form in the page only opened Substack, where people had
     to press Subscribe a second time. Substack's own form signs them up in place,
     so it takes over as the box comes near the screen, and nothing is loaded from
     Substack before that. Without JavaScript the plain form still works. */
  var W=480,H=150,boxes=[];
  function fit(){boxes.forEach(function(b){var w=b.clientWidth;if(!w)return;var k=Math.min(1,w/W),f=b.firstChild;f.style.transform=k<1?'scale('+k+')':'';b.style.height=Math.ceil(H*k)+'px'})}
  function oneStep(form){
    if(form.contains(document.activeElement))return;
    var b=document.createElement('div'),f=document.createElement('iframe');
    b.className='nbone';b.style.cssText='max-width:'+W+'px;height:'+H+'px;overflow:hidden;margin:10px 0';
    f.title='Subscribe to the neobankbeat newsletter';f.src='https://neobankbeat.substack.com/embed';
    f.setAttribute('sandbox','allow-scripts allow-same-origin allow-forms');f.setAttribute('scrolling','no');
    f.style.cssText='width:'+W+'px;height:'+H+'px;border:1px solid var(--line,#23232F);border-radius:12px;background:#fff;display:block;transform-origin:0 0;box-sizing:border-box';
    b.appendChild(f);form.parentNode.replaceChild(b,form);boxes.push(b);tint();fit();
  }
  /* the form comes from another site, so it is turned dark the way the report page does it */
  function tint(){var light=document.body.classList.contains('bw');boxes.forEach(function(b){b.firstChild.style.filter=light?'':'invert(.92) hue-rotate(180deg)'})}
  if('IntersectionObserver' in window){
    var near=new IntersectionObserver(function(es){es.forEach(function(x){if(x.isIntersecting){near.unobserve(x.target);oneStep(x.target)}})},{rootMargin:'500px 0px'});
    document.querySelectorAll('form.nbform,form.subform').forEach(function(n){near.observe(n)});
    addEventListener('resize',fit);
    if('MutationObserver' in window)new MutationObserver(tint).observe(document.body,{attributes:true,attributeFilter:['class']});
    var began=0;
    addEventListener('blur',function(){setTimeout(function(){var a=document.activeElement;
      if(!began&&a&&a.tagName==='IFRAME'&&/neobankbeat\.substack\.com\/embed/.test(a.src)){began=1;nbevt('signup_start',{place:place(a)})}},0)});
  }

  if('IntersectionObserver' in window){
    var seen={},io=new IntersectionObserver(function(es){es.forEach(function(x){
      if(!x.isIntersecting)return;io.unobserve(x.target);
      var sp=x.target.getAttribute('data-sponsor');
      if(sp)view('sponsor_view',{sponsor:sp,place:place(x.target)});
      else if(!seen.f){seen.f=1;view('signup_view',{place:place(x.target)})}
    })},{threshold:.5});
    /* the element around a form, because the form itself is replaced */
    document.querySelectorAll('form.nbform,form.subform').forEach(function(n){io.observe(n.parentNode)});
    document.querySelectorAll('#ssembed,[data-sponsor]').forEach(function(n){io.observe(n)});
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
