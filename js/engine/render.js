/* Turns recipes and notes into samples without freezing the page: work goes to background workers
   when the browser has them, and falls back to the page itself when not. */
(function (root) {
  var SL = root.Soundloft, jobs = {}, next = 1, pool = null, queue = [], failed = false, link = null, rest = 0, hello = false;
  function run(job) { return job.type === 'file' ? { channels: SL.finishSound(job.channels.map(function (c) { return c.slice(); }), job.sr, { finish: job.finish, loop: job.loop, kind: 'file', seed: 1 }), sr: job.sr } : job.type === 'sound' ? SL.renderSound(job.recipe, job) : job.type === 'note' ? { channels: SL.renderNote(job.instrument, job.settings, job.note, job), sr: job.sr } : SL.renderSong(job.song, job); }
  function source() {
    return 'self.Soundloft={modules:[],define:function(n,b){b(self.Soundloft)}};' + SL.modules.map(function (m) { return 'Soundloft.define(' + JSON.stringify(m[0]) + ',' + m[1].toString() + ');'; }).join('\n') +
      ';var run=' + run.toString() + ',SL=self.Soundloft;self.onmessage=function(e){var j=e.data;try{var r=run(j),t=[];r.channels.forEach(function(c){if(t.indexOf(c.buffer)<0)t.push(c.buffer)});self.postMessage({id:j.id,ok:r},t)}catch(x){self.postMessage({id:j.id,error:String(x&&x.message||x)})}};self.postMessage({hello:1});';
  }
  function start() {
    if (pool || failed) return;
    if (typeof Worker === 'undefined' || typeof Blob === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) { failed = true; return; }
    try {
      link = link || URL.createObjectURL(new Blob([source()], { type: 'text/javascript' })); var url = link, mine, n = Math.max(1, Math.min(3, ((root.navigator && navigator.hardwareConcurrency) || 2) - 1)), i;
      pool = mine = [];
      for (i = 0; i < n; i++) (function () { var w = { w: new Worker(url), busy: null }; w.w.onmessage = function (e) { if (e.data.hello) { hello = true; return; } done(w, e.data); }; w.w.onerror = w.w.onmessageerror = function (e) { if (e && e.preventDefault) e.preventDefault(); giveUp(); }; pool.push(w); })();
      /* Some blocked workers neither start nor complain. Every worker says hello first, so silence means the page has to do the work. */
      setTimeout(function () { setTimeout(function () { if (!hello && pool === mine) giveUp(); }, 50); }, 6000);
    } catch (e) { (pool || []).forEach(function (w) { w.w.terminate(); }); failed = true; pool = null; }
  }
  /* Nothing to do for 20 seconds: let the workers go, so a game or a world editor gets its memory back. They start again when needed. */
  function sleep() { if (!pool || Object.keys(jobs).length) return; pool.forEach(function (w) { try { w.w.terminate(); } catch (e) { } }); pool = null; }
  function giveUp() { if (failed) return; failed = true; (pool || []).forEach(function (w) { try { w.w.terminate(); } catch (e) { } if (w.busy) queue.unshift(w.busy); }); pool = null; pump(); }
  function done(w, m) { var j = jobs[m.id]; delete jobs[m.id]; w.busy = null; if (j) { if (m.error) j.no(new Error(m.error)); else j.yes(m.ok); } pump(); }
  function pump() {
    clearTimeout(rest); if (!queue.length) { if (pool && !Object.keys(jobs).length) rest = setTimeout(sleep, 20000); return; }
    if (failed) { var j = queue.shift(); setTimeout(function () { var p = jobs[j.id]; delete jobs[j.id]; try { p.yes(run(j)); } catch (e) { p.no(e); } pump(); }, 0); return; }
    pool.forEach(function (w) { if (!w.busy && queue.length) { w.busy = queue.shift(); w.w.postMessage(w.busy); } });
  }
  /* job: {type:'sound', recipe, sr, seedShift} or {type:'note', instrument, settings, note, seconds, sr, seed} or {type:'song', song, sr, tension, loop, times}, or {type:'file', channels, sr, loop, finish}. first = jump the queue. */
  SL.renderAsync = function (job, first) {
    start();
    return new Promise(function (yes, no) { var chs = job.channels; job = Object.assign({}, job); delete job.channels; job = SL.clone(job); if (chs) job.channels = chs; job.id = next++; jobs[job.id] = { yes: yes, no: no }; queue[first ? 'unshift' : 'push'](job); if (failed) { if (queue.length === 1) pump(); } else pump(); });
  };
  SL.workerSource = source;
  SL.usesWorkers = function () { return !!pool && !failed; };
})(typeof globalThis !== 'undefined' ? globalThis : self);
