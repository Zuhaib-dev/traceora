/* Hallmark · component: Traceora DevTools · modern-minimal · pre-emit critique: P4 H5 E4 S5 R5 V5 */
export const styles = `
:host{all:initial;color-scheme:dark}
.shell{
 --bg:#111315;--layer:#191c20;--raised:#25292d;--line:#303439;--text:#f3f5f7;--muted:#a6afb9;
 --accent:#63e7b2;--selected:#203c34;--blue:#78baff;--rose:#ff8982;--violet:#c9a5ff;--amber:#ffd079;
 --font:system-ui,sans-serif;--mono:SFMono-Regular,Menlo,Consolas,monospace;
 --shadow:0 14px 48px #0005,0 2px 8px #0002;--tone:var(--accent);
 color:var(--text);font:13px/1.45 var(--font);position:fixed;z-index:2147483647;text-align:left;
 container-type:inline-size;letter-spacing:0;direction:ltr
}
.shell[data-theme=light]{color-scheme:light;--bg:#ffffff;--layer:#f5f7f9;--raised:#e9eef2;--line:#d6dfe5;--text:#192530;--muted:#536373;
 --accent:#006d50;--selected:#dcf5eb;--blue:#095eb5;--rose:#b12f32;--violet:#7443b6;--amber:#905600}
@media(prefers-color-scheme:light){.shell[data-theme=system]{color-scheme:light;--bg:#ffffff;--layer:#f5f7f9;--raised:#e9eef2;--line:#d6dfe5;--text:#192530;--muted:#536373;
 --accent:#006d50;--selected:#dcf5eb;--blue:#095eb5;--rose:#b12f32;--violet:#7443b6;--amber:#905600}}
*,*::before,*::after{box-sizing:border-box;min-width:0}
[data-kind=Network]{--tone:var(--blue)}
[data-kind=React]{--tone:var(--violet)}
[data-kind=Errors]{--tone:var(--rose)}
[data-kind=State]{--tone:var(--accent)}
[data-kind=Perf]{--tone:var(--amber)}
button,input,textarea{font:inherit;color:inherit;border:0;background:none;margin:0;accent-color:var(--accent)}
button{display:inline-flex;gap:6px;align-items:center;justify-content:center;cursor:pointer;min-height:29px;min-width:29px;border-radius:5px;padding:5px;color:var(--muted);font-weight:500}
button:hover{background:var(--raised);color:var(--text)}
button:active{background:var(--line)}
button:disabled{opacity:.45;cursor:default}
:focus-visible{outline:2px solid var(--accent);outline-offset:-2px}
svg{width:16px;height:16px;flex:none;stroke-width:1.8}
.launcher{width:100%;height:100%;border-radius:50%;background:var(--bg);color:var(--accent);box-shadow:var(--shadow);touch-action:none;border:1px solid var(--line)}
.launcher svg{width:25px;height:25px}
.connection,.connection form{display:flex;align-items:center;flex-wrap:wrap;gap:5px}
.connection{padding:3px 10px;border-bottom:1px solid var(--line);font-size:12px;justify-content:flex-end}
.connection span{margin-right:auto;color:var(--muted)}
.connection [data-paired=true]{color:var(--accent)}
.ai-access{flex:1 0 100%;padding:8px 0;border-top:1px solid var(--line);overflow:auto;max-height: min(26vh,142px);overflow-wrap:anywhere}
.ai-access p{margin:4px 0}
.ai-access code{font:12px var(--mono);color:var(--accent)}
.ai-access small{color:var(--muted);font-size:11px}
.connection button[aria-expanded=true]{color:var(--accent);background:var(--selected)}
.connection input{width:140px;border:1px solid var(--line);background:var(--layer);padding:5px;border-radius:4px}
.panel{display:flex;flex-direction:column;height:100%;border:1px solid var(--line);background:var(--bg);border-radius:8px;box-shadow:var(--shadow);overflow:hidden}
.line,.brand,.tools,.filters,nav,.search,.status,footer label,.caption{display:flex;align-items:center}
.line{gap:3px;padding:7px 10px;border-bottom:1px solid var(--line)}
header,footer{background:var(--layer)}
.brand{gap:7px;cursor:grab;touch-action:none;user-select:none;font-size:15px}
.brand svg:first-child{color:var(--muted);width:12px}
.brand svg:nth-child(2){color:var(--accent);width:20px;height:20px}
.status{font-size:11px;gap:5px;margin-left:9px;color:var(--accent)}
.status:before{content:"";width:6px;height:6px;background:currentColor;border-radius:50%}
.status[data-idle=true]{color:var(--amber)}
.grow{flex:1}
.filters{gap:12px;justify-content:space-between;border-bottom:1px solid var(--line);padding:0 12px}
nav{gap:7px;flex:none}.filters select{width:100px;flex:none;background:var(--layer)}
nav button{height:42px;border-bottom:2px solid transparent;border-radius:0;padding:0 6px;font-size:12px}
nav button[aria-pressed=true]{border-color:var(--accent);color:var(--accent)}
.search{border-radius:5px;border:1px solid var(--line);color:var(--muted);padding-left:8px;background:var(--layer);width:208px}
.search svg{width:14px}
.search input{width:100%;height:27px;font-size:12px;padding:2px 6px;color:var(--text)}
.search:focus-within{border-color:var(--accent)}
.search input:focus{outline:none}
.body{flex:1;min-height:0;display:grid;grid-template-columns:var(--split) 0 minmax(0,1fr)}
.list,.inspector,.review{overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:var(--line) transparent}
.list,.waterfall{position:relative;overflow-anchor:none}
.list{border-right:1px solid var(--line)}
.virtual button{height:100%;border-radius:0}
.waterfall{max-height:224px;overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;background:var(--layer);border:1px solid var(--line);border-radius:6px}
.waterfall button{padding-inline:9px;border-left:2px solid transparent}
.panel{position:relative}
.panel:focus,.inspector:focus{outline:none}
[data-fixed=true] .brand{cursor:default}
[data-fixed=true] .brand svg:first-child{display:none}
.settings{position:absolute;right:6px;top:40px;width:min(284px,95%);max-height:calc(100% - 48px);overflow:auto;overscroll-behavior:contain;z-index:4;display:grid;gap:9px;background:var(--layer);border:1px solid var(--line);box-shadow:var(--shadow);border-radius:8px;padding:14px}
.settings label{display:grid;grid-template-columns:1fr 1fr;align-items:center}
.settings button,button[aria-expanded=true]{background:var(--raised);color:var(--text)}
.settings button:hover{background:var(--selected);color:var(--accent)}
.settings small{font-size:12px;color:var(--muted)}
.divider,.edge{cursor:ew-resize;touch-action:none;z-index:2;position:relative;margin-left:-5px;width:10px}
.edge{position:absolute;inset:10px auto 10px 0;margin:0;width:6px}
.edge[data-side=end]{left:auto;right:0}
.edge[data-axis=y]{inset:0 10px auto;cursor:ns-resize;width:auto;height:6px}
.edge:before,.divider:before{content:"";position:absolute;inset:calc(50% - 15px) auto auto 50%;width:3px;height:30px;border-radius:3px;background:var(--line);transform:translateX(-50%)}
.edge[data-axis=y]:before{inset:2px auto auto 50%;width:30px;height:3px}
:is(.edge,.divider):is(:hover,:focus-visible,:active):before{background:var(--accent)}

.row{width:100%;padding:9px 12px;border-bottom:1px solid var(--line);border-left:2px solid transparent;border-radius:0;display:grid;grid-template-columns:18px minmax(0,1fr) auto;gap:10px;text-align:left}
.row[aria-pressed=true]{background:var(--selected);background:color-mix(in srgb,var(--tone) 12%,var(--bg));border-left-color:var(--tone)}
.row svg,.caption b,.row code{color:var(--tone)}
.row strong,.heading strong,.waterfall button>span:first-child,.row small{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
strong{font-weight:550;color:var(--text)}
.row small{color:var(--muted);font-size:11px;margin-top:2px;font-variant-numeric:tabular-nums}
.row>span:last-child{text-align:right;max-width:90px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.http{color:var(--tone);margin-left:6px;font-weight:600}
code,.trace,.caption,pre,.change,.waterfall small,textarea{font:11px/1.55 var(--mono)}
.inspector{padding:0 15px 16px}
.heading{position:sticky;top:0;background:var(--bg);padding:10px 0;z-index:1}
.heading strong{flex:1;font-size:14px}
.back{display:none}
.caption{color:var(--muted);justify-content:space-between;gap:8px;flex-wrap:wrap;margin:14px 0 7px;text-transform:uppercase}
.caption{font:500 11px var(--font)}
.trace{color:var(--muted);overflow-wrap:anywhere}
.waterfall button{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) 74px;text-align:left;width:100%;font-size:12px;gap:8px}
.waterfall button[aria-pressed=true]{border-left-color:var(--tone);background:var(--raised);color:var(--text)}
.waterfall small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:right;color:var(--tone)}
.track{background:var(--line);position:relative;height:5px;overflow:hidden;border-radius:2px}
.track i{position:absolute;height:100%;background:var(--tone);border-radius:2px}
pre,.change{background:var(--layer);padding:12px;white-space:pre-wrap;overflow-wrap:anywhere;border-radius:5px;margin:10px 0 0;color:var(--text);font-size:12px;tab-size:2}
del,ins{display:block;text-decoration:none}
del{color:var(--rose)}ins{color:var(--accent)}
.tools{gap:6px;flex-wrap:wrap;margin-top:10px}
.tools button,.source,.empty button,.more{background:var(--raised);padding:5px 9px;font-size:12px;color:var(--text);border:1px solid var(--line)}
.tools button:hover,.source:hover,.more:hover{border-color:var(--muted)}
select{background:var(--raised);border:1px solid var(--line);color:var(--text);font:12px var(--font);padding:6px;border-radius:5px}
.more{margin:10px 0 0}
.tools .primary{background:var(--accent);color:var(--bg)}
.mock,.comparison{margin-top:10px;display:flex;flex-wrap:wrap;align-items:center;gap:8px;background:var(--layer);border:1px solid var(--line);padding:10px;border-radius:6px}
.mock small,.facts dt,.comparison{color:var(--muted);font-size:12px}
.comparison{display:grid;gap:4px;overflow-wrap:anywhere}
.comparison .caption{margin:0}
.facts{display:grid;grid-template-columns:auto minmax(0,1fr);gap:5px 14px;font-size:12px}
.facts dd{margin:0;overflow-wrap:anywhere;font-family:var(--mono)}
summary{cursor:pointer;color:var(--accent);padding:5px 0}
.payload{display:block;white-space:pre-wrap;overflow-wrap:anywhere;background:var(--layer);padding:8px}
.review select{align-self:flex-start}
textarea,input[type=number]{border:1px solid var(--line);border-radius:5px;padding:7px;background:var(--layer)}
textarea{width:100%;min-height:90px;resize:vertical;margin-top:8px;font-size:12px}
input[type=number]{width:80px}
.finding{width:100%;align-items:start;font-size:12px;flex-direction:column;gap:3px;text-align:left;padding:10px 14px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}
.finding b{color:var(--amber)}
.finding[data-level=error] b{color:var(--rose)}
.finding[data-level=info] b{color:var(--blue)}
.finding small{color:var(--muted);text-transform:capitalize}
.insight-count,.evidence{display:flex;align-items:center;justify-content:space-between;padding:6px 12px;gap:6px;font-size:12px;background:var(--layer);color:var(--muted)}
.evidence select{color:var(--text);background:var(--raised);border:1px solid var(--line);padding:4px;border-radius:4px;max-width:65%}
.evidence button{margin-left:auto}
.insight{border-bottom:1px solid var(--line)}
.empty{height:100%;text-align:center;display:flex;flex-direction:column;gap:9px;align-items:center;justify-content:center;color:var(--muted)}
.empty svg{width:26px;height:26px}
footer.line{font-size:11px;border-top:1px solid var(--line);border-bottom:none;color:var(--muted);min-height:33px;padding:2px 12px}
footer label{gap:6px;cursor:pointer}
.review{position:absolute;inset:0;background:var(--bg);display:flex;flex-direction:column;gap:8px;padding:16px;border-radius:8px;z-index:3}
.review textarea{flex:1}
.notice{background:var(--raised);border:1px solid var(--line);position:absolute;left:12px;bottom:44px;z-index:4;max-width:calc(100% - 24px);overflow-wrap:anywhere;color:var(--text);box-shadow:var(--shadow);padding:8px 12px}
@container(max-width:619px){
  .filters{display:grid;grid-template-columns:96px minmax(0,1fr);gap:6px;padding:0 6px 7px}nav{grid-column:1/-1}
  nav,.search{width:100%;justify-content:space-between}
  nav{gap:0}nav button{height:33px;padding:0 3px;font-size:11px}
  .body{grid-template-columns:minmax(0,1fr)}
  .body[data-detail=false]>:last-child,.body[data-detail=true]>.list,.expand{display:none}
  .back{display:inline-flex}
  .list{border:0}
  header.line{gap:0;padding:5px}
  .brand{font-size:13px;gap:4px}
}
@container(max-width:380px){
  .status:not([data-idle=true]),.brand svg:first-child{display:none}
  .status[data-idle=true]{margin-left:4px;font-size:10px}.status:before{display:none}
  .brand svg:nth-child(2){display:none}
  header button{padding:3px;min-width:26px}
  footer.line{padding:2px 6px;font-size:10px}
  .inspector{padding:0 8px 10px}
}
`;
