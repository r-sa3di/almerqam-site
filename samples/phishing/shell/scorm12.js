/* Minimal SCORM 1.2 wrapper. Works standalone (preview) when no LMS is found. After finish, nothing more is written. */
var SCORM=(function(){
  var api=null, ok=false, finished=false;
  function find(w){var n=0;while(w&&!w.API&&w.parent&&w.parent!==w&&n<10){w=w.parent;n++}return w&&w.API?w.API:null}
  function init(){
    try{api=find(window)||(window.opener?find(window.opener):null)}catch(e){api=null}
    if(!api) return false;
    try{ok=String(api.LMSInitialize(""))==="true"}catch(e){ok=false}
    return ok;
  }
  function live(){return ok&&!finished}
  function get(k){if(!live())return "";try{return api.LMSGetValue(k)}catch(e){return ""}}
  function set(k,v){if(!live())return false;try{return String(api.LMSSetValue(k,String(v)))==="true"}catch(e){return false}}
  function commit(){if(!live())return false;try{return String(api.LMSCommit(""))==="true"}catch(e){return false}}
  /* returns true only when the LMS confirms the session closed */
  function finish(){if(!live())return false;finished=true;try{return String(api.LMSFinish(""))==="true"}catch(e){return false}}
  return {init:init,get:get,set:set,commit:commit,finish:finish,connected:live,finished:function(){return finished}};
})();
