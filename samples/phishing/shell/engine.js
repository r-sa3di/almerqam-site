/* Almerqam course engine. Reads window.COURSE. RTL: forward = left, back = right. */
(function(){
  var C=window.COURSE, T=C.text;
  /* Lessons: each lesson is its own SCO, launched as index.html?lesson=N. No parameter = whole course (preview). */
  var LM=/[?&]lesson=(\d+)/.exec(location.search), LESSON=LM?+LM[1]:0;
  if(LESSON&&C.lessons){C.screens=C.screens.filter(function(s){return s.lesson===LESSON});C.title=C.lessons[LESSON-1]}
  var HASQUIZ=C.screens.some(function(s){return s.type==="quiz"});
  var st={v:1,cur:0,done:{},best:0,qa:0,data:{}};
  var main, bar, nextB, backB, hint, live;
  var esc=function(s){return String(s).replace(/[&<>"]/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]})};
  var el=function(h){var d=document.createElement("div");d.innerHTML=h;return d};

  function load(){
    var connected=SCORM.init();
    if(!connected){showErr(T.noLms)}
    else{
      var s=SCORM.get("cmi.suspend_data");
      if(s){try{var o=JSON.parse(s);if(o&&o.v===1)st=o}catch(e){}}
      if(SCORM.get("cmi.core.lesson_status")==="not attempted"){SCORM.set("cmi.core.lesson_status","incomplete")}
      SCORM.set("cmi.core.score.min",0);SCORM.set("cmi.core.score.max",100);
    }
  }
  function showErr(m){var d=document.getElementById("err");d.textContent=m;d.hidden=false}
  function clearErr(){var d=document.getElementById("err");if(d.textContent===T.saveFail)d.hidden=true}
  function reqDone(){return C.screens.every(function(s,i){return !s.required||s.type==="quiz"||st.done[s.id]})}
  function status(){
    if(!HASQUIZ) return reqDone()?"completed":"incomplete";
    if(!st.qa) return "incomplete";
    if(!reqDone()) return "incomplete";
    return st.best>=C.passMark?"passed":"failed";
  }
  function save(){
    if(!SCORM.connected()) return false;
    var data=JSON.stringify(st);
    if(data.length>4000){showErr(T.saveFail);return false} /* never drop state silently */
    /* order matters: progress data first; status and score only if everything before them was accepted */
    var ok=SCORM.set("cmi.suspend_data",data)
      &&SCORM.set("cmi.core.lesson_location",String(st.cur))
      &&(!st.qa||SCORM.set("cmi.core.score.raw",st.best))
      &&SCORM.set("cmi.core.lesson_status",status())
      &&SCORM.commit();
    if(!ok) showErr(T.saveFail); else clearErr();
    return ok;
  }
  function markDone(id){if(!st.done[id]){st.done[id]=1;save()}updateNav()}
  function updateNav(){
    var s=C.screens[st.cur];
    backB.disabled=st.cur===0;
    var last=st.cur===C.screens.length-1;
    var endL=last&&LESSON&&!HASQUIZ;
    nextB.hidden=last&&!endL;
    nextB.textContent=endL?T.endLesson:T.next;
    nextB.disabled=!(st.done[s.id]||!s.required);
    /* open web sample: a lesson opened on its own ends with a contact line instead of the "end" button */
    if(endL&&!SCORM.connected()){
      nextB.hidden=true;
      if(st.done[s.id]&&!main.querySelector(".contact")) main.insertAdjacentHTML("beforeend",'<div class="box note contact">هل تريدون تدريباً مثل هذا لموظفيكم؟ راسلونا على <a href="mailto:info@almerqam.com" dir="ltr">info@almerqam.com</a></div>');
    }
    hint.textContent=nextB.disabled&&!last?T.finishFirst:"";
    var n=C.screens.filter(function(x){return st.done[x.id]}).length;
    bar.style.width=Math.round(100*n/C.screens.length)+"%";
    document.getElementById("count").textContent=T.screen+" "+(st.cur+1)+" / "+C.screens.length;
  }
  /* Narration: audio/<screen-id>.mp3 when the screen has narr:true. Text stays on screen; the bar hides if the file is missing. */
  var AUD=null;
  function stopAudio(){if(AUD){try{AUD.pause()}catch(e){}AUD=null}
    if(main){var vs=main.querySelectorAll("video");for(var i=0;i<vs.length;i++){try{vs[i].pause()}catch(e){}}}}
  function narr(s){
    stopAudio();
    if(!s.narr) return;
    narrAt(s.id,main);
  }
  function narrAt(id,host){
    var w=document.createElement("div");w.className="narr";w.hidden=true;
    w.innerHTML='<button class="btn narr-b" aria-pressed="false">'+T.listen+'</button><span class="narr-note">'+T.aiVoice+'</span>';
    host.appendChild(w);
    var a=new Audio();a.preload="metadata";AUD=a;
    var bt=w.querySelector("button");
    function lab(){var on=!a.paused;bt.textContent=on?T.pause:T.listen;bt.setAttribute("aria-pressed",String(on))}
    a.addEventListener("loadedmetadata",function(){w.hidden=false});
    a.addEventListener("error",function(){w.hidden=true});
    a.addEventListener("play",lab);a.addEventListener("pause",lab);a.addEventListener("ended",lab);
    bt.onclick=function(){if(a.paused){var pr=a.play();if(pr&&pr.catch)pr.catch(function(){w.hidden=true})}else{a.pause()}};
    a.src="audio/"+id+".mp3";
  }
  function go(i){
    stopAudio();
    st.cur=Math.max(0,Math.min(C.screens.length-1,i));
    render();save();
  }
  function render(){
    var s=C.screens[st.cur];
    main.innerHTML='<p class="scr-count" id="count"></p><h1 tabindex="-1">'+s.title+'</h1>';
    narr(s);
    var body=document.createElement("div");main.appendChild(body);
    (R[s.type]||R.content)(s,body);
    updateNav();
    main.querySelector("h1").focus();
    window.scrollTo(0,0);
  }
  function say(m){live.textContent="";setTimeout(function(){live.textContent=m},50)}

  var R={};
  R.content=function(s,b){b.innerHTML=s.html||"";markDone(s.id)};
  R.hotspot=function(s,b){
    /* spots: {x,y,hazard,label,text?,fb}. If every spot has a label, a text list gives the same evidence (label + text) before choosing. */
    var found=(st.data[s.id]||[]).slice();
    var need=s.spots.filter(function(p){return p.hazard}).length;
    b.innerHTML=(s.html||"")+'<p class="counter" aria-live="polite"></p><div class="scene-wrap"><div class="scene">'+s.svg+'</div></div><p class="swipe">'+T.swipe+'</p><div class="fbx" aria-live="polite"></div>';
    var sc=b.querySelector(".scene"), cnt=b.querySelector(".counter"), fb=b.querySelector(".fbx"), alt=null;
    if(s.spots.every(function(p){return p.label})){var dt=document.createElement("details");dt.className="alt";dt.innerHTML='<summary>'+T.altList+'</summary>'+(s.altIntro||"")+'<ol class="alt-l"></ol>';b.appendChild(dt);alt=dt.querySelector("ol")}
    function upd(){var n=found.filter(function(k){return s.spots[k].hazard}).length;cnt.textContent=T.found.replace("{n}",n).replace("{t}",need);if(n===need)markDone(s.id)}
    s.spots.forEach(function(p,k){
      var name=T.area+" "+(k+1)+(p.label?": "+p.label:"");
      var bt=document.createElement("button");bt.className="hs";bt.style.left=p.x+"%";bt.style.top=p.y+"%";
      bt.setAttribute("aria-label",name);bt.setAttribute("aria-pressed","false");
      bt.innerHTML='<span class="lbl" aria-hidden="true">'+(k+1)+'</span>';
      var b2=null,f2=null,tag=null;
      if(alt){var li=document.createElement("li");b2=document.createElement("button");b2.className="btn alt-b";b2.setAttribute("aria-pressed","false");
        b2.innerHTML=(k+1)+'. <strong>'+p.label+'</strong>'+(p.text?': '+p.text:'')+' <span class="tag"></span>';
        tag=b2.querySelector(".tag");f2=document.createElement("div");f2.className="fb";f2.setAttribute("aria-live","polite");
        li.appendChild(b2);li.appendChild(f2);alt.appendChild(li)}
      function box(){return '<div class="box '+(p.hazard?"bad":"ok")+'"><strong>'+(p.hazard?T.hazard:T.notHazard)+'</strong> '+p.fb+'</div>'}
      function show(withFb){
        var word=p.hazard?T.hazard:T.notHazard;
        bt.classList.add(p.hazard?"found":"safe");bt.setAttribute("aria-pressed","true");bt.setAttribute("aria-label",name+" ("+word+")");
        bt.querySelector(".lbl").textContent=(k+1)+(p.hazard?" !":" ✓");
        if(b2){b2.setAttribute("aria-pressed","true");tag.textContent="("+word+")";if(withFb)f2.innerHTML=box()}
      }
      if(found.indexOf(k)>=0) show(false);
      function pick(fromList){
        if(found.indexOf(k)<0){found.push(k);st.data[s.id]=found}
        show(fromList);
        if(!fromList) fb.innerHTML=box();
        upd();
      }
      bt.onclick=function(){pick(false)};
      if(b2) b2.onclick=function(){pick(true)};
      sc.appendChild(bt);
    });
    upd();
  };
  R.classify=function(s,b){
    var ans=st.data[s.id]||{};
    b.innerHTML=(s.html||"")+'<ul class="list"></ul>';
    var ul=b.querySelector("ul");
    function check(){if(s.items.every(function(it,k){return ans[k]!==undefined}))markDone(s.id)}
    s.items.forEach(function(it,k){
      var li=document.createElement("li");li.className="item";
      li.innerHTML='<div>'+it.t+'</div><div class="acts" role="group"></div><div class="fb" aria-live="polite"></div>';
      var acts=li.querySelector(".acts"), f=li.querySelector(".fb");
      s.labels.forEach(function(lab,v){
        var bt=document.createElement("button");bt.className="btn";bt.textContent=lab;bt.setAttribute("aria-pressed","false");
        bt.onclick=function(){ans[k]=v;st.data[s.id]=ans;paint();check()};
        acts.appendChild(bt);
      });
      function paint(){
        var bs=acts.querySelectorAll("button");
        for(var j=0;j<bs.length;j++){bs[j].setAttribute("aria-pressed",String(ans[k]===j))}
        if(ans[k]===undefined){f.innerHTML="";return}
        var right=[].concat(it.a).indexOf(ans[k])>=0; /* it.a may list several acceptable answers */
        f.innerHTML='<div class="box '+(right?"ok":"bad")+'"><strong>'+(right?T.right:T.notQuite)+'</strong> '+it.fb+'</div>';
      }
      paint();ul.appendChild(li);
    });
    check();
  };
  R.choice=function(s,b){
    /* Only the latest choice is shown. A wrong choice can be changed; the right one locks the question with its feedback. */
    var d=st.data[s.id], pick=-1;
    if(typeof d==="number") pick=d;
    else if(d&&d.length){pick=d[d.length-1];d.forEach(function(k){if(s.options[k]&&s.options[k].ok)pick=k})} /* older saved format */
    b.innerHTML=(s.html||"")+'<div class="opts" role="group"></div><div class="fbx" aria-live="polite"></div>';
    var box=b.querySelector(".opts"), fb=b.querySelector(".fbx"), btns=[];
    function paint(){
      var locked=pick>=0&&s.options[pick].ok;
      btns.forEach(function(bt,k){var o=s.options[k], mk=bt.querySelector(".mk");
        bt.classList.remove("right","wrong");if(mk)mk.remove();
        bt.setAttribute("aria-pressed",String(k===pick));
        if(k===pick){bt.classList.add(o.ok?"right":"wrong");bt.insertAdjacentHTML("beforeend",'<span class="mk">'+(o.ok?(T.mkRight||""):(T.mkWrong||""))+'</span>')}
        bt.disabled=locked&&k!==pick;bt.setAttribute("aria-disabled",String(locked))});
      if(pick<0){fb.innerHTML="";return}
      var o=s.options[pick];
      fb.innerHTML='<div class="box '+(o.ok?"ok":"bad")+'"><strong>'+(o.ok?T.right:T.tryAgain)+'</strong> '+o.fb+'</div>';
    }
    s.options.forEach(function(o,k){
      var bt=document.createElement("button");bt.className="opt";bt.innerHTML=o.t;
      bt.onclick=function(){if(pick>=0&&s.options[pick].ok)return;pick=k;st.data[s.id]=pick;paint();if(o.ok)markDone(s.id);else save()};
      btns.push(bt);box.appendChild(bt);
    });
    paint();if(pick>=0&&s.options[pick].ok)markDone(s.id);
  };
  R.multi=function(s,b){
    var sel=(st.data[s.id]&&st.data[s.id].sel)||[], checked=st.data[s.id]&&st.data[s.id].c;
    b.innerHTML=(s.html||"")+'<div class="opts" role="group"></div><button class="btn primary chk">'+T.check+'</button><div class="fbx" aria-live="polite"></div>'+(s.after?'<div class="after" hidden>'+s.after+'</div>':'');
    var box=b.querySelector(".opts"), fb=b.querySelector(".fbx"), after=b.querySelector(".after");
    var btns=s.options.map(function(o,k){
      var bt=document.createElement("button");bt.className="opt";bt.innerHTML=o.t;
      bt.setAttribute("aria-pressed",String(sel.indexOf(k)>=0));
      bt.onclick=function(){var i=sel.indexOf(k);if(i<0)sel.push(k);else sel.splice(i,1);bt.setAttribute("aria-pressed",String(i<0));st.data[s.id]={sel:sel,c:checked};if(checked){show();save()}};
      box.appendChild(bt);return bt;
    });
    function show(){
      var allRight=true, html="";
      s.options.forEach(function(o,k){var on=sel.indexOf(k)>=0;btns[k].classList.remove("right","wrong");
        if(o.ok)btns[k].classList.add("right");else if(on)btns[k].classList.add("wrong");
        var mk=btns[k].querySelector(".mk");if(!mk){mk=document.createElement("span");mk.className="mk";btns[k].appendChild(mk)}
        mk.textContent=o.ok?(on?(T.mkRight||""):(T.mkMissed||"")):(on?(T.mkWrong||""):"");
        if(on!==o.ok)allRight=false;
        if(on!==o.ok&&o.fb) html+='<li><strong>'+(o.ok?(T.missedOpt||""):(T.wrongOpt||""))+'</strong> «'+o.t+'»: '+o.fb+'</li>';});
      fb.innerHTML='<div class="box '+(allRight?"ok":"bad")+'"><strong>'+(allRight?T.right:T.marked)+'</strong>'+(html?'<ul>'+html+'</ul>':'')+'</div>';
      if(after)after.hidden=false;
      markDone(s.id);
    }
    b.querySelector(".chk").onclick=function(){checked=true;st.data[s.id]={sel:sel,c:true};show()};
    if(checked)show();
  };
  R.quiz=function(s,b){
    b.innerHTML=(s.html||"")+'<form novalidate></form>';
    var f=b.querySelector("form");
    s.questions.forEach(function(q,k){
      var fs=document.createElement("fieldset");fs.className="q";
      var h='<legend>'+(k+1)+'. '+q.q+'</legend>';
      q.o.forEach(function(o,j){h+='<label><input type="radio" name="q'+k+'" value="'+j+'"><span>'+o+'</span></label>'});
      fs.innerHTML=h+'<div class="fb" aria-live="polite"></div>';f.appendChild(fs);
    });
    var res=document.createElement("div");res.setAttribute("aria-live","polite");
    var sub=document.createElement("button");sub.type="submit";sub.className="btn primary";sub.textContent=T.submit;
    f.appendChild(sub);f.appendChild(res);
    if(st.qa) res.innerHTML='<div class="box note">'+T.prevBest.replace("{s}",st.best)+'</div>';
    f.onsubmit=function(e){
      e.preventDefault();
      var miss=0,right=0;
      s.questions.forEach(function(q,k){var v=f.querySelector('input[name=q'+k+']:checked');if(!v)miss++});
      if(miss){res.innerHTML='<div class="box warn">'+T.answerAll.replace("{n}",miss)+'</div>';return}
      s.questions.forEach(function(q,k){
        var v=+f.querySelector('input[name=q'+k+']:checked').value, ok=v===q.a;
        if(ok)right++;
        var fs=f.querySelectorAll(".q")[k];
        fs.querySelector(".fb").innerHTML='<div class="box '+(ok?"ok":"bad")+'"><strong>'+(ok?T.right:T.notQuite)+'</strong> '+q.fb+'</div>';
        Array.prototype.forEach.call(fs.querySelectorAll("input"),function(i){i.disabled=true});
        if(!ok){var L=fs.querySelectorAll("label")[q.a];L.classList.add("correct");L.insertAdjacentHTML("beforeend",'<span class="sr"> ('+T.correctAns+')</span>')}
      });
      var score=Math.round(100*right/s.questions.length);
      st.qa++;if(score>st.best)st.best=score;markDone(s.id);
      var saved=save(), pass=score>=C.passMark;
      var msg='<div class="box '+(pass?"ok":"bad")+'"><div class="score">'+score+'%</div>'+(pass?T.passed:T.failed.replace("{m}",C.passMark))
        +(st.best>score?'<br>'+T.bestKept.replace("{s}",st.best):'')
        +(!reqDone()?'<br>'+T.reqLeft:'')
        +'<br><small>'+(saved?T.recorded:T.notRecorded)+'</small></div>';
      res.innerHTML=msg;sub.hidden=true;
      var again=document.createElement("button");again.type="button";again.className="btn";again.textContent=T.retake;
      again.onclick=function(){render()};res.appendChild(again);
      updateNav();say(score+"%");
    };
  };
  R.end=function(s,b){
    var stt=status(), conn=SCORM.connected();
    var msg=stt==="passed"?T.endPassed.replace("{s}",st.best)+(LESSON&&T.endCheck?" "+T.endCheck:""):T.endNot;
    if(!conn) msg+=" "+(T.previewNote||"");
    b.innerHTML=(s.html||"")+'<div class="box '+(stt==="passed"?"ok":"warn")+'">'+msg+'</div>'+(s.after||"");
    markDone(s.id);
  };

  /* Phone inbox scenario: sort a fixed bank of messages, then a review round and one retry (separate screens). */
  var CH={
    email:'<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="2" y="5" width="20" height="14" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M3 7l9 6 9-6" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    sms:'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5 4v-4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z" fill="none" stroke="currentColor" stroke-width="2"/></svg>',
    chat:'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="11" r="9" fill="none" stroke="currentColor" stroke-width="2"/><circle cx="8" cy="11" r="1.4" fill="currentColor"/><circle cx="12" cy="11" r="1.4" fill="currentColor"/><circle cx="16" cy="11" r="1.4" fill="currentColor"/></svg>'
  };
  function msgHtml(m,full){
    return '<div class="m-head"><span class="m-ch ch-'+m.ch+'">'+CH[m.ch]+'<span>'+T.ch[m.ch]+'</span></span><span class="m-time">'+m.time+'</span></div>'
      +'<div class="m-from"><strong>'+m.from+'</strong>'+(m.addr?' <bdi class="m-addr" dir="ltr">'+m.addr+'</bdi>':'')+'</div>'
      +(m.subj?'<div class="m-subj">'+m.subj+'</div>':'')
      +(full?'<div class="m-body">'+m.body+'</div>':'<div class="m-prev">'+(m.prev||prev(m.body))+'</div>');
  }
  function prev(h){var t=String(h).replace(/<svg[\s\S]*?<\/svg>/g," ").replace(/<br>/g," ").replace(/<[^>]+>/g,"").replace(/\s+/g," ").trim();return t.length>48?t.slice(0,46)+"…":t}
  function srcOf(s){return C.screens.filter(function(x){return x.id===s.src})[0]||s}
  function missed(s){var src=srcOf(s),d=st.data[s.src]||{};if(!d.f)return null;
    return src.msgs.map(function(m,k){return k}).filter(function(k){return d.a[k]!==(src.msgs[k].phish?1:0)})}
  function phone(inner){return '<div class="phone"><div class="ph-bar"><span>'+(T.clock||"9:41")+'</span><span>'+T.phoneTitle+'</span></div><div class="ph-screen">'+inner+'</div></div>'}
  function sortUI(b,s,msgs,order,ans,opts){
    /* opts.instant: feedback after each answer (retry); otherwise only after "finish". */
    var wrap=document.createElement("div");wrap.className="inbox";b.appendChild(wrap);
    var open=-1;
    function draw(){
      if(open<0){
        var h='<ul class="ph-list">';
        order.forEach(function(k){var m=msgs[k],a=ans[k];
          h+='<li><button class="ph-item'+(a!==undefined?' done':'')+'" data-k="'+k+'">'+msgHtml(m,false)
            +'<span class="ph-tag">'+(a===undefined?T.notSorted:s.labels[a])+'</span></button></li>'});
        wrap.innerHTML=phone(h+'</ul>');
        Array.prototype.forEach.call(wrap.querySelectorAll(".ph-item"),function(bt){bt.onclick=function(){open=+bt.getAttribute("data-k");draw()}});
        if(opts.focus!==undefined){var f=wrap.querySelector('[data-k="'+opts.focus+'"]');if(f)f.focus();opts.focus=undefined}
      }else{
        var m=msgs[open],a=ans[open];
        var h='<button class="ph-back">'+T.backToList+'</button><article class="ph-msg" tabindex="-1">'+msgHtml(m,true)+'</article>'
          +'<div class="ph-acts" role="group" aria-label="'+T.yourCall+'">'+s.labels.map(function(l,v){return '<button class="btn'+(v?' warnb':'')+'" aria-pressed="'+(a===v)+'" data-v="'+v+'">'+l+'</button>'}).join("")+'</div>'
          +(opts.locked&&opts.locked(open)?'<p class="locked">'+(T.locked||"")+'</p>':'')+'<div class="fbx" aria-live="polite"></div><button class="ph-back ph-back2">'+T.backToList+'</button>';
        wrap.innerHTML=phone(h);
        var fb=wrap.querySelector(".fbx");
        function feed(){if(opts.instant&&ans[open]!==undefined){var ok=ans[open]===(m.phish?1:0);
          fb.innerHTML='<div class="box '+(ok?'ok':'bad')+'"><strong>'+(ok?T.right:T.notQuite)+'</strong> '+m.fb+'</div>'}}
        feed();
        Array.prototype.forEach.call(wrap.querySelectorAll(".ph-back"),function(x){x.onclick=function(){opts.focus=open;open=-1;draw()}});
        Array.prototype.forEach.call(wrap.querySelectorAll(".ph-acts .btn"),function(bt){bt.onclick=function(){
          if(opts.locked&&opts.locked(open)){say(T.locked||"");return}
          ans[open]=+bt.getAttribute("data-v");opts.save();
          Array.prototype.forEach.call(wrap.querySelectorAll(".ph-acts .btn"),function(x){x.setAttribute("aria-pressed",String(x===bt))});
          feed();say(T.sortedAs+" "+s.labels[ans[open]]);opts.changed();
          if(opts.instant&&!wrap.querySelector(".locked"))wrap.querySelector(".ph-acts").insertAdjacentHTML("afterend",'<p class="locked">'+(T.locked||"")+'</p>');
        }});
        wrap.querySelector(".ph-msg").focus();
      }
    }
    draw();return draw;
  }
  R.inbox=function(s,b){
    var d=st.data[s.id]||(st.data[s.id]={a:{},f:0});
    b.innerHTML=(s.html||"")+'<p class="counter" aria-live="polite"></p>';
    var cnt=b.querySelector(".counter"), order=s.msgs.map(function(m,k){return k});
    var fin=document.createElement("div");
    var draw=sortUI(b,s,s.msgs,order,d.a,{save:function(){st.data[s.id]=d;save()},locked:function(){return d.f},changed:upd});
    b.appendChild(fin);
    function upd(){
      var n=Object.keys(d.a).length;cnt.textContent=T.sorted.replace("{n}",n).replace("{t}",s.msgs.length);
      if(d.f){var ms=missed({src:s.id})||[];fin.innerHTML='<div class="box '+(ms.length?'warn':'ok')+'" tabindex="-1">'+T.sortResult.replace("{r}",s.msgs.length-ms.length).replace("{t}",s.msgs.length)+' '+(ms.length?T.goReview:T.allRight)+'</div>';markDone(s.id);return}
      fin.innerHTML=n===s.msgs.length?'<button class="btn primary">'+T.finishSort+'</button>':'';
      var bt=fin.querySelector("button");if(bt)bt.onclick=function(){d.f=1;st.data[s.id]=d;save();draw();upd();var r=fin.querySelector(".box");if(r)r.focus();say(fin.textContent)};
    }
    upd();
  };
  R.inboxReview=function(s,b){
    var src=srcOf(s), ms=missed(s);
    if(!ms){b.innerHTML='<div class="box warn">'+T.sortFirst+'</div>';return}
    var h=s.html||"";
    if(!ms.length) h+='<div class="box ok">'+T.reviewNone+'</div>'+(s.none||"");
    else{h+='<p>'+T.reviewIntro.replace("{n}",ms.length)+'</p>';
      ms.forEach(function(k){var m=src.msgs[k];
        h+='<div class="rev"><div class="ph-msg mini">'+msgHtml(m,true)+'</div><div class="box '+(m.phish?'bad':'ok')+'"><p class="chose">'+T.youChose+' «'+src.labels[(st.data[s.src].a)[k]]+'»</p><strong>'+(m.phish?T.wasPhish:T.wasReal)+'</strong> '+m.fb+(m.signs?'<ul>'+m.signs.map(function(x){return '<li>'+x+'</li>'}).join("")+'</ul>':'')+'</div></div>'})}
    b.innerHTML=h;markDone(s.id);
  };
  R.inboxRetry=function(s,b){
    var src=srcOf(s), ms=missed(s);
    if(!ms){b.innerHTML='<div class="box warn">'+T.sortFirst+'</div>';return}
    if(!ms.length){b.innerHTML=(s.html||"")+'<div class="box ok">'+T.retryNone+'</div>';markDone(s.id);return}
    var d=st.data[s.id]||(st.data[s.id]={a:{}});
    var order=ms.slice().reverse();
    b.innerHTML=(s.html||"")+'<p>'+T.retryIntro.replace("{n}",ms.length)+'</p><p class="counter" aria-live="polite"></p>';
    var cnt=b.querySelector(".counter");
    sortUI(b,src,src.msgs,order,d.a,{instant:true,save:function(){st.data[s.id]=d;save()},changed:upd,locked:function(k){return d.a[k]!==undefined}});
    function upd(){var n=order.filter(function(k){return d.a[k]!==undefined}).length;
      cnt.textContent=T.sorted.replace("{n}",n).replace("{t}",order.length);if(n===order.length)markDone(s.id)}
    upd();
  };

  /* ===== Branching scenario: ONE required screen; routing happens inside it, never through Next/Back. =====
     s.start: first node id. s.nodes: {id:{type:"cp"|"info"|"end", title, html, narr, choices:[{id,t,fb,to}], next, lines:[{when:"regex on path",html}]}}
     s.recap, s.prompt: shown after every ending. State in st.data[s.id] = {n:node, ph:"c"|"f", pk:choice index, p:"1b2a"}.
     Done latch = st.done[s.id], set when an ending is shown; replay never clears it. */
  R.branch=function(s,b){
    var fresh=function(){return {n:s.start,ph:"c",pk:-1,p:""}};
    var own=function(id){return typeof id==="string"&&Object.prototype.hasOwnProperty.call(s.nodes,id)};
    /* A saved state is accepted only if its path can be walked from the start through the declared graph
       and its node/phase/choice match where that walk ends. Anything else restarts the route; it never awards completion. */
    function valid(d){
      if(!d||typeof d!=="object"||typeof d.p!=="string"||d.p.length%2||d.p.length>16||!own(d.n)||(d.ph!=="c"&&d.ph!=="f")) return false;
      var n=s.start, chain=[n], lastCp=null, lastK=-1;
      for(var i=0;i<d.p.length;i+=2){
        while(own(n)&&s.nodes[n].type==="info") n=s.nodes[n].next;
        if(!own(n)||s.nodes[n].type!=="cp") return false;
        var cid=d.p.substr(i,2), ch=s.nodes[n].choices, k=-1;
        for(var j=0;j<ch.length;j++) if(ch[j].id===cid) k=j;
        if(k<0) return false;
        lastCp=n;lastK=k;n=ch[k].to;
      }
      if(d.ph==="f") return lastCp!==null&&d.n===lastCp&&d.pk===lastK;
      if(lastCp===null) return d.n===s.start&&d.pk===-1;
      chain=[n];while(own(n)&&s.nodes[n].type==="info"){n=s.nodes[n].next;chain.push(n)}
      return chain.indexOf(d.n)>=0&&d.pk===-1;
    }
    var d=st.data[s.id];
    if(!valid(d)) d=fresh();
    var nd=s.nodes[d.n];
    st.data[s.id]=d;
    stopAudio();  /* never leave a previous node's narration playing when this screen is redrawn */
    function put(){st.data[s.id]=d;save()}
    function goNode(id){stopAudio();d.n=own(id)?id:s.start;d.ph="c";d.pk=-1;put();R.branch(s,b);focusTop()}
    function restart(){stopAudio();d=fresh();put();R.branch(s,b);focusTop()}
    function focusTop(){var h=b.querySelector(".br-title");if(h)h.focus()}
    /* Layout: top bar (decision number, history dots, small restart link), node, then ONE clear way forward. */
    var taken=[], n0=s.start;
    for(var i=0;i<d.p.length;i+=2){while(s.nodes[n0].type==="info")n0=s.nodes[n0].next;var cc=s.nodes[n0].choices.filter(function(x){return x.id===d.p.substr(i,2)})[0];taken.push(cc);n0=cc.to}
    var atStart=d.n===s.start&&d.ph==="c", isEnd=nd.type==="end";
    var lbl=nd.type==="cp"?(T.decision||"")+" "+(d.ph==="f"?taken.length:taken.length+1):(nd.type==="info"?(T.whatNext||""):"");
    var dots=taken.map(function(c){return '<i class="'+(c.ok?"g":"r")+'"></i>'}).join("")+(nd.type==="cp"&&d.ph==="c"?'<i class="now"></i>':"");
    var top=isEnd?"":'<div class="br-top"><span class="br-step">'+lbl+'</span><span class="br-dots" aria-hidden="true">'+dots+'</span><span class="br-sp"></span>'
      +(atStart?"":'<button class="br-restart br-link" aria-label="'+(T.restartMidSr||T.restartMid)+'">'+T.restartMid+'</button>')+'</div>';
    b.innerHTML=(atStart?(s.html||""):"")+'<div class="branch">'+top+'<h2 class="br-title" tabindex="-1">'+(nd.title||"")+'</h2><div class="br-body">'+(nd.html||"")+'</div></div>';
    var box=b.querySelector(".branch");
    var rb=box.querySelector(".br-restart");if(rb)rb.onclick=restart;
    if(nd.narr) narrAt(s.id+"-"+d.n,box);
    var KEYS=["أ","ب","ج","د","هـ"];
    if(nd.type==="cp"){
      if(d.ph==="c"){
        var opts=document.createElement("div");opts.className="opts";opts.setAttribute("role","group");box.appendChild(opts);
        nd.choices.forEach(function(c,k){
          var bt=document.createElement("button");bt.className="opt";bt.setAttribute("data-k",KEYS[k]||"");bt.innerHTML=c.t;bt.setAttribute("aria-label",bt.textContent.trim());  /* name = choice text only; the letter badge is decorative */
          bt.onclick=function(){if(d.ph!=="c")return;d.pk=k;d.ph="f";stopAudio();d.p=d.p+c.id;put();R.branch(s,b);var f=b.querySelector(".br-fb");if(f)f.focus()};  /* focus alone announces the feedback; no second live-region message */
          opts.appendChild(bt);
        });
      } else {
        var c=nd.choices[d.pk];
        box.insertAdjacentHTML("beforeend",'<div class="br-picked"><span class="br-pl">'+(T.yourChoice||"")+'</span> '+c.t+'</div>');
        var graded=nd.choices.some(function(x){return x.ok}), tone=graded?(c.ok?"ok":"warn"):"note";  /* courses without ok flags keep a neutral box */
        var head=tone==="ok"?T.safe:(tone==="warn"?T.risky:"");
        var fb=document.createElement("div");fb.className="box "+tone+" br-fb";fb.tabIndex=-1;fb.innerHTML=(head?'<strong class="br-tag">'+head+'</strong> ':"")+c.fb;box.appendChild(fb);
        var go2=document.createElement("button");go2.className="btn primary br-go";go2.textContent=T.cont;go2.onclick=function(){goNode(c.to)};box.appendChild(go2);
      }
    } else if(nd.type==="info"){
      var go3=document.createElement("button");go3.className="btn primary br-go";go3.textContent=T.cont;go3.onclick=function(){goNode(nd.next)};box.appendChild(go3);
    } else if(isEnd){
      if(nd.badge)box.querySelector(".br-title").insertAdjacentHTML("beforebegin",'<div class="br-end '+(nd.tone||"")+'">'+nd.badge+'</div>');
      (nd.lines||[]).forEach(function(l){if(new RegExp(l.when).test(d.p))box.insertAdjacentHTML("beforeend",'<div class="box warn">'+l.html+'</div>')});
      if(s.recap)box.insertAdjacentHTML("beforeend",'<div class="box ok">'+s.recap+'</div>');
      if(s.prompt)box.insertAdjacentHTML("beforeend",'<div class="box note">'+s.prompt+'</div>');
      if(T.storyDone)box.insertAdjacentHTML("beforeend",'<p class="br-done">'+T.storyDone+'</p>');
      markDone(s.id);
      var rs=document.createElement("button");rs.className="btn br-restart";rs.textContent=T.restart;rs.onclick=restart;box.appendChild(rs);
    }
  };
  /* ===== Video: local file, burned-in captions, full transcript. Done on "ended" OR the explicit transcript button (opening alone does not count). ===== */
  R.video=function(s,b){
    b.innerHTML=(s.html||"")+'<div class="vid"><video controls preload="metadata" playsinline></video></div>'
      +'<p class="narr-note">'+T.aiVoice+'</p><div class="box warn vid-err" hidden>'+T.videoMissing+'</div>'
      +'<details class="transcript"><summary>'+T.transcript+'</summary><div class="tr">'+(s.transcript||"")+'</div>'
      +'<button class="btn primary tr-done">'+T.readTranscript+'</button></details>';
    var v=b.querySelector("video"), det=b.querySelector("details"), er=b.querySelector(".vid-err");
    function fail(){er.hidden=false;det.open=true}
    v.addEventListener("ended",function(){markDone(s.id)});
    v.addEventListener("error",fail);
    v.setAttribute("aria-label",s.title);
    v.src="video/"+s.file;
    b.querySelector(".tr-done").onclick=function(){markDone(s.id);say(T.readTranscript)};
  };

  var t0=Date.now();
  document.addEventListener("DOMContentLoaded",function(){
    document.documentElement.lang=C.lang;document.documentElement.dir=C.dir;document.title=C.title;
    document.getElementById("ctitle").textContent=C.title;
    main=document.querySelector("main");bar=document.querySelector(".progress span");
    nextB=document.getElementById("next");backB=document.getElementById("back");hint=document.getElementById("hint");live=document.getElementById("live");
    nextB.textContent=T.next;backB.textContent=T.back;
    nextB.onclick=function(){
      if(st.cur<C.screens.length-1){go(st.cur+1);return}
      var old=main.querySelector(".endmsg");if(old)old.remove();
      if(!SCORM.connected()){main.insertAdjacentHTML("beforeend",'<div class="box warn endmsg" role="status">'+T.noLms+'</div>');return}
      var fin=closeOut(true);
      if(fin===null){main.insertAdjacentHTML("beforeend",'<div class="box warn endmsg" role="status">'+(T.endRetry||T.notRecorded)+'</div>');return} /* recoverable: session still open, learner can press again */
      nextB.hidden=true;backB.hidden=true;
      main.insertAdjacentHTML("beforeend",fin?'<div class="box ok endmsg" role="status">'+T.lessonDone+'</div>':'<div class="box warn endmsg" role="status">'+(T.finishFail||T.notRecorded)+'</div>');
    };backB.onclick=function(){go(st.cur-1)};
    load();render();
    var BYE=false;
    /* One checked closing sequence: time, exit=suspend, progress/status, commit; then finish.
       explicit (End button): any refused write returns null and keeps the session open for a retry.
       unload: best effort, then finish. Nothing is written after finish. */
    function closeOut(explicit){
      if(BYE) return false; stopAudio();
      if(!SCORM.connected()) return false;
      var sec=Math.round((Date.now()-t0)/1000),h=Math.floor(sec/3600),m=Math.floor(sec%3600/60),x=sec%60;
      var p=function(n,w){n=String(n);while(n.length<w)n="0"+n;return n};
      var ok=SCORM.set("cmi.core.session_time",p(h,4)+":"+p(m,2)+":"+p(x,2))
        &&SCORM.set("cmi.core.exit","suspend")  /* keep resume data, also after passing */
        &&save();
      if(!ok&&explicit){showErr(T.saveFail);return null}
      BYE=true;
      return SCORM.finish()&&ok;
    }
    function bye(){closeOut(false)}
    window.addEventListener("pagehide",bye);window.addEventListener("beforeunload",bye);
  });
})();
