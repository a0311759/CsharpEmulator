

// UI logic for the C# compiler page. Needs cc.js (the compiler) loaded first.
const $ = id => document.getElementById(id), code = $('code'), out = $('out'), hlc = $('hlc');

const EX = {
    "Hello World": `using System;

class Program
{
    static void Main()
    {
        Console.WriteLine("Hello, World!");
    }
}
`,

    "Read input (ReadLine)": `using System;

class Program
{
    static void Main()
    {
        Console.Write("Your name: ");
        string name = Console.ReadLine() ?? "Guest";

        Console.Write("Two numbers: ");
        string input = Console.ReadLine() ?? "";

        string[] parts = input.Split(
            ' ',
            StringSplitOptions.RemoveEmptyEntries
        );

        if (parts.Length != 2 ||
            !int.TryParse(parts[0], out int a) ||
            !int.TryParse(parts[1], out int b))
        {
            Console.WriteLine("Please enter two valid integers separated by a space.");
            return;
        }

        Console.WriteLine($"Hello, {name}! {a} + {b} = {a + b}");
    }
}
`,

    "Classes, interfaces, inheritance": `using System;
using System.Collections.Generic;
using System.Linq;

interface IShape
{
    double Area();
    string Name { get; }
}

abstract class Shape : IShape
{
    public abstract double Area();
    public virtual string Name => GetType().Name;
    public override string ToString() => $"{Name} with area {Area():F2}";
}

class Circle : Shape
{
    public double Radius { get; }

    public Circle(double r)
    {
        Radius = r;
    }

    public override double Area() => Math.PI * Radius * Radius;
}

class Rect : Shape
{
    private readonly double w, h;

    public Rect(double w, double h)
    {
        this.w = w;
        this.h = h;
    }

    public override double Area() => w * h;
    public override string Name => "Rectangle";
}

class Program
{
    static void Main()
    {
        List<IShape> shapes = new()
        {
            new Circle(1.5),
            new Rect(2, 3)
        };

        foreach (var s in shapes)
            Console.WriteLine(s);

        Console.WriteLine($"Total: {shapes.Sum(s => s.Area()):F3}");
    }
}
`,

    "LINQ & collections": `using System;
using System.Collections.Generic;
using System.Linq;

class Program
{
    static void Main()
    {
        var words = new[]
        {
            "apple", "avocado", "banana",
            "blueberry", "cherry", "date"
        };

        var byLetter = words.GroupBy(w => w[0])
            .Select(g => new
            {
                Letter = g.Key,
                Count = g.Count(),
                Words = string.Join(", ", g)
            });

        foreach (var g in byLetter)
            Console.WriteLine($"{g.Letter}: {g.Count} -> {g.Words}");

        var squares = Enumerable.Range(1, 10)
            .Where(n => n % 2 == 0)
            .Select(n => n * n)
            .ToList();

        Console.WriteLine(string.Join(" ", squares));

        Console.WriteLine(
            $"Sum={squares.Sum()} Avg={squares.Average()} Max={squares.Max()}"
        );

        var counts = new Dictionary<string, int>();

        foreach (var w in "the cat and the hat and the bat".Split(' '))
            counts[w] = counts.GetValueOrDefault(w) + 1;

        foreach (var kv in counts.OrderByDescending(k => k.Value).ThenBy(k => k.Key))
            Console.WriteLine($"{kv.Key,-5} {kv.Value}");
    }
}
`,

    "Records, patterns, tuples, yield": `using System;
using System.Collections.Generic;
using System.Linq;

record Person(string Name, int Age);

enum Color
{
    Red,
    Green,
    Blue
}

class Program
{
    static string Describe(object o) => o switch
    {
        int n when n < 0 => "negative int",
        int n => $"int {n}",
        string { Length: > 3 } s => $"long string '{s}'",
        string s => $"short string '{s}'",
        Person { Age: >= 18 } p => $"adult {p.Name}",
        Person p => $"minor {p.Name}",
        null => "null",
        _ => "something else"
    };

    static (int min, int max) MinMax(int[] xs)
    {
        int lo = xs[0], hi = xs[0];

        foreach (var x in xs)
        {
            lo = Math.Min(lo, x);
            hi = Math.Max(hi, x);
        }

        return (lo, hi);
    }

    static IEnumerable<int> Fib()
    {
        int a = 0, b = 1;

        while (true)
        {
            yield return a;
            (a, b) = (b, a + b);
        }
    }

    static void Main()
    {
        foreach (object o in new object[]
        {
            -5, 7, "hi", "hello",
            new Person("Ann", 30),
            new Person("Bo", 9),
            null,
            2.5
        })
        {
            Console.WriteLine(Describe(o));
        }

        var (lo, hi) = MinMax(new[] { 4, 9, 1, 7 });
        Console.WriteLine($"min={lo} max={hi}");

        Console.WriteLine(string.Join(", ", Fib().Take(10)));

        var p = new Person("Cy", 40);
        Console.WriteLine(p with { Age = 41 });

        Console.WriteLine($"{Color.Green} = {(int)Color.Green}");

        try
        {
            int[] a = new int[2];
            a[3] = 1;
        }
        catch (IndexOutOfRangeException e)
        {
            Console.WriteLine("Caught: " + e.Message);
        }
        finally
        {
            Console.WriteLine("done");
        }
    }
}
`
};


// ---------- syntax highlighting ----------
const CTL = new Set('if else for foreach while do switch case default break continue return goto throw try catch finally new this base yield await async when is as in out ref using lock checked unchecked'.split(' '));
const TYPES = new Set('int uint long ulong short ushort byte sbyte float double decimal bool char string object void var dynamic class struct interface enum record namespace static const readonly public private protected internal abstract virtual override sealed partial delegate event operator implicit explicit params get set init where List Dictionary HashSet Queue Stack StringBuilder IEnumerable Func Action Tuple'.split(' '));
const CONSTS = new Set('null true false Console Math Convert Enumerable'.split(' '));
const TOKEN = /(\/\/[^\n]*|\/\*[\s\S]*?(?:\*\/|$))|("(?:\\.|[^"\\\n])*"?|'(?:\\.|[^'\\\n])*'?)|(^[ \t]*#[ \t]*\w+)|(<[A-Za-z_][\w.\/]*>)|(\b0[xX][0-9a-fA-F]+[uUlL]*\b|\b\d+\.?\d*(?:[eE][+-]?\d+)?[fFuUlL]*\b|\.\d+\b)|([A-Za-z_]\w*)|([\s\S])/gm;
const esc = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
function highlight(src){
  let html = '';
  TOKEN.lastIndex = 0;
  let m, afterInclude = false;
  while((m = TOKEN.exec(src)) !== null){
    const t = m[0];
    if(m[1]) html += `<span class="k-com">${esc(t)}</span>`;
    else if(m[2]) html += `<span class="k-str">${esc(t)}</span>`;
    else if(m[3]){ html += `<span class="k-pre">${esc(t)}</span>`; afterInclude = /include/.test(t); continue; }
    else if(m[4]) html += afterInclude ? `<span class="k-str">${esc(t)}</span>` : esc(t);
    else if(m[5]) html += `<span class="k-num">${esc(t)}</span>`;
    else if(m[6]){
      let cls = '';
      if(CTL.has(t)) cls = 'k-ctl';
      else if(TYPES.has(t)) cls = 'k-type';
      else if(CONSTS.has(t) || (/^[A-Z][A-Z0-9_]{2,}$/.test(t))) cls = 'k-const';
      else if(/^\s*\(/.test(src.slice(TOKEN.lastIndex, TOKEN.lastIndex + 40))) cls = 'k-fn';
      html += cls ? `<span class="${cls}">${esc(t)}</span>` : esc(t);
    } else html += esc(t);
    if(!/^\s*$/.test(t)) afterInclude = false;
  }
  return html + '\n ';
}
const SAVE_KEY = 'cs-code';   // sessionStorage: survives page reloads in this tab, cleared when the tab is closed
function paint(){ hlc.innerHTML = highlight(code.value); syncScroll(); try { sessionStorage.setItem(SAVE_KEY, code.value); } catch(e){} }
function syncScroll(){ hlc.style.transform = `translate(${-code.scrollLeft}px, ${-code.scrollTop}px)`; }
code.addEventListener('input', paint);
code.addEventListener('scroll', syncScroll);
code.addEventListener('keydown', e => {
  if(e.key === 'Tab'){ e.preventDefault(); code.setRangeText('    ', code.selectionStart, code.selectionEnd, 'end'); paint(); }
  else if(e.key === 'Enter' && (e.ctrlKey || e.metaKey)){ e.preventDefault(); run(); }
  else if(e.key === 'Enter' && !e.shiftKey && !e.altKey){
    const s = code.selectionStart, v = code.value, ls = v.lastIndexOf('\n', s - 1) + 1;
    let ind = /^[ \t]*/.exec(v.slice(ls, s))[0];
    if(/\{\s*$/.test(v.slice(ls, s))) ind += '    ';
    e.preventDefault(); code.setRangeText('\n' + ind, s, code.selectionEnd, 'end'); paint();
  }
});
for(const k in EX){ const o = document.createElement('option'); o.textContent = k; $('ex').appendChild(o); }
$('ex').onchange = () => { code.value = EX[$('ex').value]; code.scrollTop = 0; paint(); };
let saved = null; try { saved = sessionStorage.getItem(SAVE_KEY); } catch(e){}
code.value = saved !== null ? saved : EX["Hello World"]; paint();

// ---------- run / interactive console ----------
let sess = null, worker = null, runId = 0, workerBroken = false, pending = null, live = null;
const FALLBACK_TIMEOUT = 20000;   // only used when Web Workers are unavailable (e.g. opened from file://)
function span(cls, text){ const s = document.createElement('span'); if(cls) s.className = cls; s.textContent = text; return s; }

// --- live (streamed) output while a program is still running ---
function showLive(){
  if(!live || live.shown) return;
  live.shown = true; out.textContent = '';
  $('stop').style.display = ''; $('hint').textContent = 'Running... press Stop to cancel.';
  const buf = live.buf; live.buf = []; appendLive(buf);
}
function pushLive(chunks){ if(!live) return; if(live.shown) appendLive(chunks); else live.buf.push(...chunks); }
function appendLive(chunks){
  const near = out.scrollHeight - out.scrollTop - out.clientHeight < 40;
  for(const c of chunks){
    const dec = live.decs[c.s] || (live.decs[c.s] = new TextDecoder('utf-8'));
    const text = dec.decode(Uint8Array.from(c.t, ch => ch.charCodeAt(0)), {stream: true});
    if(!text) continue;
    if(!live.cur || live.cur.s !== c.s){
      const sp = document.createElement('span');
      if(c.s === 2) sp.className = 'e'; out.appendChild(sp); live.cur = {s: c.s, sp};
    }
    live.cur.sp.appendChild(document.createTextNode(text));   // many small nodes: appending to one huge node copies it every time
  }
  if(near) out.scrollTop = out.scrollHeight;
}
function endLive(){ if(live){ clearTimeout(live.timer); live = null; } $('stop').style.display = 'none'; }

function showPrompt(r){
    const inp = document.createElement('input');
    inp.setAttribute('aria-label', 'Program input'); inp.autocomplete = 'off'; inp.spellcheck = false;
    inp.oninput = () => { inp.style.width = Math.max(6, inp.value.length + 1) + 'ch'; };
    inp.onkeydown = e => {
      if(e.key === 'Enter'){ e.preventDefault(); submit(); }
      else if(e.ctrlKey && e.key.toLowerCase() === 'd'){ e.preventDefault(); sendEOF(); }
    };
    pending = {inp, outLen: r.outLen};
    out.appendChild(inp); inp.focus();
    $('send').style.display = ''; $('eof').style.display = '';
    $('hint').textContent = 'Waiting for input. Type it, then press Enter or Send.';
}

// --- final render (adds the echoed input lines) ---
function render(r){
  endLive();
  out.textContent = '';
  const names = {1: '', 2: 'e', 3: 'in'};
  for(const c of r.chunks) out.appendChild(span(names[c.stream], c.text));
  $('eof').style.display = 'none'; $('send').style.display = 'none'; $('hint').textContent = ''; pending = null;
  if(r.needInput) showPrompt(r);
  else {
    if(r.error) out.appendChild(span('e', '\n' + r.error + '\n'));
    out.appendChild(span('m', `\n[Program exited with code ${r.code} after ${r.ms} ms]`));
  }
  out.scrollTop = out.scrollHeight;
}

function finishStreamed(r){
  endLive(); $('hint').textContent = '';
  if(r.needInput){ showPrompt(r); return; }
  if(r.error) out.appendChild(span('e', '\n' + r.error + '\n'));
  out.appendChild(span('m', `\n[Program exited with code ${r.code} after ${r.ms} ms]`));
  out.scrollTop = out.scrollHeight;
}
// --- running: worker first, main thread as fallback ---
function makeWorker(){
  if(workerBroken) return null;
  try { return new Worker('worker.js'); } catch(e){ workerBroken = true; return null; }
}
(function probe(){
  const w = makeWorker(); if(!w) return;
  const t = setTimeout(() => { workerBroken = true; w.terminate(); }, 2500);
  w.onmessage = e => { if(e.data && e.data.t === 'pong'){ clearTimeout(t); w.terminate(); } };
  w.onerror = ev => { clearTimeout(t); workerBroken = true; if(ev.preventDefault) ev.preventDefault(); };
  w.postMessage({ping: 1});
})();
const runOpts = () => ({stdin: sess.input, eof: sess.eof, marks: sess.marks, startTime: sess.t0});
function stepMain(){
  endLive(); $('hint').textContent = 'Running...';
  const id = runId;
  setTimeout(() => {
    if(id !== runId || !sess) return;
    const o = runOpts(); o.timeoutMs = sess.ticks ? FALLBACK_TIMEOUT : 0;
    render(CC.run(sess.comp, o));
  }, 20);
}
function fallBackToMain(){
  endLive(); sess.useWorker = false;
  if(!sess.ticks){ sess.comp = CC.compile(sess.src, {ticks: true}); sess.ticks = true; }
  stepMain();
}
function step(){
  const id = ++runId;
  if(worker){ worker.terminate(); worker = null; }
  endLive();
  if(sess.deep || !sess.useWorker){ stepMain(); return; }
  const w = makeWorker();
  if(!w){ fallBackToMain(); return; }
  worker = w;
  live = {buf: [], shown: false, decs: {}, cur: null, timer: setTimeout(showLive, 150)};
  w.onmessage = e => {
    if(id !== runId) return;
    const m = e.data;
    if(m.t === 'out') pushLive(m.chunks);
    else if(m.t === 'done'){
      w.terminate(); worker = null;
      if(m.r.error && /stack overflow/i.test(m.r.error) && !sess.deep){
        sess.deep = true; stepMain(); return;   // the page's own thread has a deeper JS stack than a worker
      }
      if(m.r.streamed){ showLive(); finishStreamed(m.r); return; }
      render(m.r);
    }
  };
  w.onerror = ev => { if(id !== runId) return; if(ev.preventDefault) ev.preventDefault(); w.terminate(); worker = null; workerBroken = true; fallBackToMain(); };
  w.postMessage({comp: sess.comp, opts: runOpts()});
}

// --- input handling ---
function commit(){
  if(!pending) return false;
  const v = pending.inp.value;
  sess.marks.push({pos: pending.outLen, text: v + '\n'}); sess.input += v + '\n';
  return true;
}
function submit(){ if(commit()) step(); }
function sendEOF(){
  if(!pending) return;
  if(pending.inp.value !== '') commit();   // keep text typed but not yet sent
  sess.eof = true; step();
}
$('send').onclick = submit;
$('eof').onclick = sendEOF;
$('stop').onclick = () => {
  runId++; if(worker){ worker.terminate(); worker = null; }
  if(live && !live.shown) showLive();
  endLive(); sess = null; pending = null;
  out.appendChild(span('m', '\n[Stopped]')); $('hint').textContent = '';
};
out.addEventListener('click', () => { const i = out.querySelector('input'); if(i && !getSelection().toString()) i.focus(); });

function run(){
  endLive(); runId++; if(worker){ worker.terminate(); worker = null; }
  out.textContent = ''; $('hint').textContent = 'Compiling...'; $('send').style.display = $('eof').style.display = 'none';
  setTimeout(() => {
    const useWorker = !workerBroken;
    let comp;
    try { comp = CC.compile(code.value, {ticks: !useWorker}); }
    catch(e){
      $('hint').textContent = '';
      out.appendChild(span('e', e.line !== undefined ? `Program.cs(${e.line}): error ${e.message}\n` : 'Compiler error: ' + e.message + '\n'));
      return;
    }
    sess = {comp, src: code.value, ticks: !useWorker, useWorker, input: '', eof: false, marks: [], t0: Date.now(), deep: false};
    step();
  }, 15);
}
$('run').onclick = run;


// ---------- download / open ----------
function download(name, text){
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], {type: 'text/plain'})); a.download = name;
  document.body.appendChild(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
}
$('dl-c').onclick = () => download('Program.cs', code.value);
$('dl-out').onclick = () => download('output.txt', [...out.childNodes].filter(n => n.nodeName !== 'INPUT').map(n => n.textContent).join(''));
$('open').onchange = e => {
  const f = e.target.files[0]; if(!f) return;
  const rd = new FileReader(); rd.onload = () => { code.value = String(rd.result); code.scrollTop = 0; paint(); }; rd.readAsText(f); e.target.value = '';
};
