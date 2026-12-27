// Painel visual do Automatizador de Vendas Paleo (v3 — fluxo visual simplificado, com funções próprias,
// identidade escuro brasa do Junior, mobile-first, sem framework).
// Layout de app: sidebar no desktop / barra inferior no celular, Início com
// cards, automações em cards com busca, construtor de fluxo em nós conectados
// com prévia de conversa (DM), grade de posts com folha de toggles por post.
// Sem handlers inline: tudo via data-* + delegação de eventos (handler inline
// com aspas dentro do template literal quebrava o script inteiro — ver teste).
export const ADMIN_HTML = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>Automatizador de Vendas Paleo — painel</title>
<style>
:root{--bg:#0c0a09;--surface:#171310;--surface2:#201914;--surface3:#2a2018;--ink:#f5efe6;--muted:#b8aa98;--ember:#ff6b35;--ember2:#ff8c5a;--gold:#d9a441;--line:#2c231b;--ok:#7bc47f;--bad:#e0655a;--radius:16px;--shadow:0 12px 32px rgba(0,0,0,.45)}
*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
[hidden]{display:none!important}
html{scroll-behavior:smooth}
body{margin:0;background:radial-gradient(900px 500px at 85% -10%,rgba(255,107,53,.13),transparent 60%),radial-gradient(700px 420px at -10% 110%,rgba(217,164,65,.08),transparent 60%),var(--bg);color:var(--ink);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;min-height:100dvh}
button{font-family:inherit}
a{color:var(--gold)}
svg.ic{width:20px;height:20px;flex:none;stroke:currentColor;fill:none;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}
svg.ic.sm{width:15px;height:15px}
/* ---------- login ---------- */
#login{min-height:100dvh;display:flex;align-items:center;justify-content:center;padding:20px}
.login-card{width:100%;max-width:380px;background:linear-gradient(160deg,var(--surface2),var(--surface));border:1px solid var(--line);border-radius:22px;padding:34px 28px;box-shadow:var(--shadow);animation:rise .45s ease both}
.logo{display:flex;align-items:center;gap:12px}
.logo-mark{width:46px;height:46px;border-radius:14px;background:linear-gradient(145deg,var(--ember),#c2410c);display:flex;align-items:center;justify-content:center;font-weight:900;font-size:24px;color:#fff7ed;box-shadow:0 8px 20px rgba(255,107,53,.35);transform:rotate(-4deg)}
.logo-name{font-size:20px;font-weight:800;letter-spacing:-.02em;line-height:1.1}
.logo-name span{color:var(--ember)}
.logo-sub{color:var(--muted);font-size:12.5px;margin-top:2px}
@keyframes rise{from{opacity:0;transform:translateY(14px)}to{opacity:1;transform:none}}
@keyframes fadeIn{from{opacity:0}to{opacity:1}}
@keyframes pop{from{opacity:0;transform:translateY(10px) scale(.98)}to{opacity:1;transform:none}}
/* ---------- layout app ---------- */
#app{display:flex;min-height:100dvh}
aside{width:238px;flex:none;position:fixed;inset:0 auto 0 0;padding:22px 16px;border-right:1px solid var(--line);background:rgba(18,14,11,.86);backdrop-filter:blur(10px);display:flex;flex-direction:column;gap:6px;z-index:20}
aside .logo{padding:2px 8px 20px}
.nav-btn{display:flex;align-items:center;gap:12px;width:100%;text-align:left;background:transparent;border:0;color:var(--muted);padding:12px 14px;border-radius:12px;font-size:15px;font-weight:600;cursor:pointer;transition:.18s;position:relative}
.nav-btn:hover{background:var(--surface2);color:var(--ink)}
.nav-btn.on{background:linear-gradient(90deg,rgba(255,107,53,.18),rgba(255,107,53,.05));color:var(--ink)}
.nav-btn.on:before{content:"";position:absolute;left:-16px;top:20%;bottom:20%;width:3px;border-radius:3px;background:var(--ember)}
.nav-btn.on svg{color:var(--ember)}
.nav-btn .count{margin-left:auto;background:var(--surface3);color:var(--gold);font-size:11.5px;font-weight:800;border-radius:999px;padding:1px 8px}
.nav-new{margin:14px 0 4px;background:linear-gradient(145deg,var(--ember),#ea580c);color:#fff7ed;justify-content:center;box-shadow:0 8px 22px rgba(255,107,53,.3)}
.nav-new:hover{background:linear-gradient(145deg,var(--ember2),var(--ember));color:#fff}
.nav-new.on:before{display:none}
.side-foot{margin-top:auto;color:var(--muted);font-size:12px;padding:10px 8px 0;border-top:1px solid var(--line);line-height:1.5}
.side-foot button{background:none;border:0;color:var(--muted);cursor:pointer;font-size:12.5px;padding:4px 0;text-decoration:underline}
main{flex:1;margin-left:238px;padding:30px 34px 60px;max-width:1180px;width:100%}
.view{animation:fadeIn .3s ease both}
.view-head{display:flex;align-items:flex-end;justify-content:space-between;gap:16px;margin-bottom:22px;flex-wrap:wrap}
.view-head h2{margin:0;font-size:27px;letter-spacing:-.02em}
.view-head p{margin:4px 0 0;color:var(--muted);font-size:14px}
/* ---------- botões / inputs ---------- */
.btn{background:linear-gradient(145deg,var(--ember),#ea580c);color:#fff7ed;border:0;border-radius:12px;padding:11px 18px;font-weight:700;cursor:pointer;font-size:14.5px;transition:.18s;display:inline-flex;align-items:center;gap:8px;justify-content:center}
.btn:hover{transform:translateY(-1px);box-shadow:0 8px 20px rgba(255,107,53,.3)}
.btn:active{transform:none}
.btn.ghost{background:var(--surface2);color:var(--ink);border:1px solid var(--line);box-shadow:none}
.btn.ghost:hover{border-color:var(--ember);box-shadow:none}
.btn.danger{background:transparent;color:var(--bad);border:1px solid rgba(224,101,90,.5);box-shadow:none}
.btn.small{padding:8px 13px;font-size:13.5px;border-radius:10px}
.btn[disabled]{opacity:.55;pointer-events:none}
label.f{display:block;font-size:13px;font-weight:600;color:var(--muted);margin:16px 0 6px}
input[type=text],input[type=password],input[type=url],textarea,select{width:100%;background:var(--bg);border:1px solid var(--line);color:var(--ink);border-radius:12px;padding:12px 14px;font-size:15px;font-family:inherit;transition:border-color .15s,box-shadow .15s}
input:focus,textarea:focus,select:focus{outline:none;border-color:var(--ember);box-shadow:0 0 0 3px rgba(255,107,53,.18)}
textarea{min-height:104px;resize:vertical;line-height:1.5}
.search{position:relative;max-width:420px;flex:1;min-width:220px}
.search svg{position:absolute;left:13px;top:50%;transform:translateY(-50%);color:var(--muted)}
.search input{padding-left:42px;border-radius:999px;background:var(--surface)}
/* toggle grande */
.sw{position:relative;width:52px;height:30px;flex:none;cursor:pointer;display:inline-block}
.sw input{opacity:0;width:100%;height:100%;position:absolute;margin:0;cursor:pointer;z-index:2}
.sw i{position:absolute;inset:0;background:#3a2d22;border-radius:999px;transition:.22s}
.sw i:after{content:"";position:absolute;width:22px;height:22px;border-radius:50%;background:var(--muted);top:4px;left:4px;transition:.22s}
.sw input:checked + i{background:linear-gradient(145deg,var(--ember),#ea580c);box-shadow:0 4px 14px rgba(255,107,53,.4)}
.sw input:checked + i:after{left:26px;background:#fff}
.sw.mini{width:44px;height:25px}.sw.mini i:after{width:17px;height:17px}.sw.mini input:checked + i:after{left:23px}
/* ---------- início ---------- */
.stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:14px;margin-bottom:26px}
.stat{background:linear-gradient(160deg,var(--surface2),var(--surface));border:1px solid var(--line);border-radius:var(--radius);padding:18px;animation:pop .4s ease both}
.stat .ic-wrap{width:38px;height:38px;border-radius:11px;background:rgba(255,107,53,.14);color:var(--ember);display:flex;align-items:center;justify-content:center;margin-bottom:12px}
.stat b{font-size:30px;letter-spacing:-.02em;display:block;line-height:1}
.stat span{color:var(--muted);font-size:13px}
.stat.gold .ic-wrap{background:rgba(217,164,65,.14);color:var(--gold)}
.stat.ok .ic-wrap{background:rgba(123,196,127,.14);color:var(--ok)}
.stat.bad .ic-wrap{background:rgba(224,101,90,.14);color:var(--bad)}
.home-grid{display:grid;grid-template-columns:1.2fr .8fr;gap:16px;align-items:start}
.panel{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:20px}
.panel h3{margin:0 0 14px;font-size:16px;display:flex;align-items:center;gap:9px}
.panel h3 svg{color:var(--ember)}
.mini-row{display:flex;align-items:center;gap:12px;padding:11px 0;border-top:1px solid var(--line)}
.mini-row:first-of-type{border-top:0}
.dot{width:9px;height:9px;border-radius:50%;background:#4a3a2c;flex:none}
.dot.on{background:var(--ok);box-shadow:0 0 0 4px rgba(123,196,127,.15)}
.mini-row .grow{flex:1;min-width:0}
.mini-row .t{font-weight:650;font-size:14.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mini-row .s{color:var(--muted);font-size:12.5px}
.quick{display:grid;gap:10px}
.quick button{display:flex;align-items:center;gap:12px;background:var(--surface2);border:1px solid var(--line);color:var(--ink);border-radius:13px;padding:15px;font-size:14.5px;font-weight:650;cursor:pointer;text-align:left;transition:.18s}
.quick button:hover{border-color:var(--ember);transform:translateX(3px)}
.quick button svg{color:var(--ember)}
.quick button small{display:block;color:var(--muted);font-weight:400;font-size:12.5px;margin-top:1px}
/* ---------- modelos prontos ---------- */
var TPL_STATUS={pronto:"",teste:"em teste",aguardando:"aguardando ativação",futuro:"em preparação"};
function renderTemplates(){
  var g=$("tplGrid");if(!g)return;
  g.innerHTML=state.templates.length?state.templates.map(function(t){
    return '<article class="tpl"><h3>'+esc(t.name)+'</h3><div class="note">'+esc(t.note||"")+'</div>'+
    '<div class="meta"><span class="chip kw">'+esc(t.keyword)+'</span>'+
    ((t.requireFollow||t.followGateOptOut!==true)?'<span class="chip gold">convite de seguidor (suave)</span>':"")+
    (t.funnel?'<span class="chip">funil: '+esc(t.funnel.stage)+(t.funnel.nextKeywords.length?" → "+esc(t.funnel.nextKeywords.join("/")):"")+'</span>':"")+
    (TPL_STATUS[t.status]?'<span class="st">'+TPL_STATUS[t.status]+'</span>':"")+'</div>'+
    '<button class="btn small ghost use-tpl" data-tpl="'+esc(t.id)+'" style="margin-top:8px">'+icon("copy","sm")+'Usar modelo</button></article>';
  }).join(""):'<p style="color:var(--muted);font-size:13px">Modelos indisponíveis agora.</p>';
}
async function useTemplate(id){
  try{
    var a=await api("/api/admin/templates/"+encodeURIComponent(id)+"/use",{method:"POST"});
    toast("Modelo duplicado e pausado: "+a.name+" 🦴 Edita e liga no post");
    await load();
  }catch(e){toast(e.message)}
}

/* ---------- automações ---------- */
.auto-card{background:linear-gradient(160deg,var(--surface2),var(--surface));border:1px solid var(--line);border-radius:var(--radius);padding:18px 20px;margin-bottom:13px;transition:.18s;animation:pop .35s ease both}
.auto-card:hover{border-color:#453325}
.auto-card.off{opacity:.62}
.auto-top{display:flex;align-items:center;gap:14px}
.auto-ava{width:46px;height:46px;border-radius:14px;background:rgba(255,107,53,.14);color:var(--ember);display:flex;align-items:center;justify-content:center;flex:none}
.auto-card.off .auto-ava{background:var(--surface3);color:var(--muted)}
.auto-top .grow{flex:1;min-width:0}
.auto-top h3{margin:0;font-size:16.5px;letter-spacing:-.01em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.status-txt{font-size:12px;font-weight:700;color:var(--ok)}
.auto-card.off .status-txt{color:var(--muted)}
.chips{display:flex;gap:7px;flex-wrap:wrap;margin-top:13px}
.chip{display:inline-flex;align-items:center;gap:6px;background:var(--bg);border:1px solid var(--line);color:var(--muted);font-size:12px;font-weight:600;border-radius:999px;padding:5px 11px}
.chip.kw{color:var(--ember);border-color:rgba(255,107,53,.45);background:rgba(255,107,53,.08);font-weight:800;letter-spacing:.02em}
.chip.gold{color:var(--gold);border-color:rgba(217,164,65,.4)}
.auto-actions{display:flex;gap:8px;margin-top:15px;flex-wrap:wrap}
.icon-btn{background:var(--surface2);border:1px solid var(--line);color:var(--muted);border-radius:10px;padding:8px 12px;cursor:pointer;display:inline-flex;align-items:center;gap:7px;font-size:13px;font-weight:600;transition:.15s}
.icon-btn:hover{color:var(--ink);border-color:var(--ember)}
.icon-btn.danger:hover{color:var(--bad);border-color:var(--bad)}
/* ---------- posts ---------- */
.stories-row{display:flex;gap:14px;overflow-x:auto;padding:4px 2px 16px;scrollbar-width:none}
.stories-row::-webkit-scrollbar{display:none}
.story-item{flex:none;width:82px;text-align:center;cursor:pointer;background:none;border:0;color:var(--muted);font-size:11.5px;padding:0}
.story-ring{width:72px;height:72px;border-radius:50%;padding:3px;background:conic-gradient(from 210deg,var(--ember),var(--gold),#c2410c,var(--ember));margin:0 auto 6px;transition:.2s}
.story-item:hover .story-ring{transform:scale(1.05)}
.story-ring img{width:100%;height:100%;border-radius:50%;object-fit:cover;display:block;border:3px solid var(--bg);background:var(--surface2)}
.posts-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:15px}
.post-card{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);overflow:hidden;cursor:pointer;transition:.2s;animation:pop .35s ease both;text-align:left;padding:0;color:var(--ink);width:100%}
.post-card:hover{transform:translateY(-3px);border-color:#453325;box-shadow:var(--shadow)}
.post-thumb{position:relative;aspect-ratio:1;background:var(--surface2)}
.post-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.post-kind{position:absolute;top:10px;left:10px;background:rgba(12,10,9,.78);backdrop-filter:blur(4px);color:#fff;font-size:10.5px;font-weight:800;letter-spacing:.06em;text-transform:uppercase;border-radius:999px;padding:4px 10px;display:inline-flex;gap:5px;align-items:center}
.post-count{position:absolute;top:10px;right:10px;background:linear-gradient(145deg,var(--ember),#ea580c);color:#fff;font-size:11px;font-weight:800;border-radius:999px;padding:4px 10px;display:inline-flex;gap:5px;align-items:center;box-shadow:0 4px 12px rgba(255,107,53,.45)}
.post-count.zero{background:rgba(12,10,9,.78);color:var(--muted);box-shadow:none}
.post-body{padding:12px 14px 14px}
.post-cap{font-size:13px;line-height:1.45;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;min-height:38px}
.post-meta{color:var(--muted);font-size:12px;margin-top:7px;display:flex;gap:12px}
.post-meta span{display:inline-flex;gap:5px;align-items:center}
/* folha do post */
.overlay{position:fixed;inset:0;background:rgba(5,3,2,.68);backdrop-filter:blur(3px);z-index:40;display:flex;align-items:flex-end;justify-content:center;animation:fadeIn .2s ease both}
.sheet{background:var(--surface);border:1px solid var(--line);border-bottom:0;border-radius:22px 22px 0 0;width:100%;max-width:560px;max-height:88dvh;overflow-y:auto;padding:14px 22px 30px;animation:sheetUp .32s cubic-bezier(.2,.9,.3,1) both}
@keyframes sheetUp{from{transform:translateY(46px);opacity:.4}to{transform:none;opacity:1}}
.sheet-grip{width:44px;height:5px;border-radius:5px;background:var(--surface3);margin:0 auto 16px}
.sheet-head{display:flex;gap:14px;align-items:center;margin-bottom:6px}
.sheet-head img{width:64px;height:64px;border-radius:14px;object-fit:cover;background:var(--surface2)}
.sheet-head h3{margin:0 0 3px;font-size:16px}
.sheet-head p{margin:0;color:var(--muted);font-size:12.5px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.toggle-row{display:flex;align-items:center;gap:13px;padding:15px 2px;border-top:1px solid var(--line)}
.toggle-row .grow{flex:1;min-width:0}
.toggle-row .t{font-weight:650;font-size:15px}
.toggle-row .s{color:var(--muted);font-size:12.5px;margin-top:1px}
.toggle-row .s b{color:var(--ember)}
/* modal confirmação */
.modal-wrap{align-items:center;padding:20px}
.modal{background:var(--surface);border:1px solid var(--line);border-radius:20px;max-width:400px;width:100%;padding:26px;animation:pop .25s ease both;text-align:center}
.modal .ic-wrap{width:52px;height:52px;border-radius:16px;background:rgba(224,101,90,.14);color:var(--bad);display:flex;align-items:center;justify-content:center;margin:0 auto 14px}
.modal h3{margin:0 0 8px;font-size:18px}
.modal p{color:var(--muted);font-size:14px;line-height:1.55;margin:0 0 20px}
.modal .row-btns{display:flex;gap:10px}
.modal .row-btns .btn{flex:1}
/* ---------- construtor de fluxo ---------- */
.builder{display:grid;grid-template-columns:minmax(0,1fr) 340px;gap:26px;align-items:start}
.flow{position:relative;padding-left:8px}
.node{position:relative;background:linear-gradient(160deg,var(--surface2),var(--surface));border:1px solid var(--line);border-radius:18px;margin-bottom:0;transition:border-color .2s;animation:pop .35s ease both}
.node.open{border-color:rgba(255,107,53,.55);box-shadow:0 10px 28px rgba(0,0,0,.35)}
.node.dim{opacity:.55}
.node-head{width:100%;display:flex;align-items:center;gap:14px;background:none;border:0;color:var(--ink);padding:17px 18px;cursor:pointer;text-align:left}
.node-num{width:38px;height:38px;border-radius:12px;background:rgba(255,107,53,.15);color:var(--ember);display:flex;align-items:center;justify-content:center;flex:none;font-weight:800}
.node.open .node-num{background:linear-gradient(145deg,var(--ember),#ea580c);color:#fff}
.node-head .grow{flex:1;min-width:0}
.node-head h4{margin:0;font-size:15.5px}
.node-head p{margin:2px 0 0;color:var(--muted);font-size:12.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.node-head .chev{color:var(--muted);transition:transform .25s}
.node.open .chev{transform:rotate(180deg)}
.node-body{display:none;padding:2px 18px 20px;border-top:1px dashed var(--line)}
.node.open .node-body{display:block;animation:fadeIn .25s ease both}
.connector{width:2px;height:30px;margin-left:35px;background:repeating-linear-gradient(180deg,var(--ember) 0 5px,transparent 5px 10px);opacity:.65;position:relative}
.connector:after{content:"";position:absolute;bottom:-1px;left:50%;transform:translateX(-50%);border:5px solid transparent;border-top:6px solid var(--ember)}
.checks{display:flex;gap:9px;flex-wrap:wrap}
.check-pill{display:inline-flex;align-items:center;gap:8px;background:var(--bg);border:1px solid var(--line);border-radius:999px;padding:9px 15px;font-size:13.5px;font-weight:600;cursor:pointer;transition:.15s;color:var(--muted)}
.check-pill input{accent-color:var(--ember);width:16px;height:16px;margin:0}
.check-pill:has(input:checked){border-color:var(--ember);color:var(--ink);background:rgba(255,107,53,.09)}
.switch-line{display:flex;align-items:center;gap:13px;background:var(--bg);border:1px solid var(--line);border-radius:13px;padding:13px 15px;margin-top:14px}
.switch-line .grow{flex:1}
.switch-line .t{font-weight:650;font-size:14.5px}
.switch-line .s{color:var(--muted);font-size:12.5px}
.media-pick{display:grid;gap:6px;max-height:240px;overflow-y:auto;margin-top:8px}
.media-pick label{display:flex;gap:11px;align-items:center;background:var(--bg);border:1px solid var(--line);border-radius:12px;padding:8px 12px;cursor:pointer;font-size:13px;color:var(--muted)}
.media-pick img{width:38px;height:38px;border-radius:9px;object-fit:cover;background:var(--surface2)}
.media-pick input{accent-color:var(--ember);width:17px;height:17px;flex:none}
.media-pick label:has(input:checked){border-color:var(--ember);color:var(--ink)}
/* botões de link da entrega */
.link-btns{display:grid;gap:10px;margin-top:8px}
.link-btn-row{display:grid;grid-template-columns:1fr 1.4fr auto;gap:8px;align-items:center;background:var(--bg);border:1px solid var(--line);border-radius:13px;padding:10px}
.link-btn-row input{padding:10px 12px;font-size:14px}
.link-btn-row .rm{background:rgba(224,101,90,.1);border:1px solid rgba(224,101,90,.4);color:var(--bad);border-radius:10px;width:38px;height:42px;cursor:pointer;font-size:16px}
.add-link-btn{width:100%;margin-top:10px}
.field-hint{color:var(--muted);font-size:12.5px;margin-top:8px;line-height:1.5}
@media(max-width:560px){.link-btn-row{grid-template-columns:1fr auto}.link-btn-row input[type=url]{grid-column:1/-1;order:3}}
.save-bar{position:sticky;bottom:16px;margin-top:24px;background:rgba(23,19,16,.92);backdrop-filter:blur(8px);border:1px solid var(--line);border-radius:16px;padding:13px;display:flex;gap:10px;box-shadow:var(--shadow);z-index:5}
.save-bar .btn{flex:1;padding:14px;font-size:15px}
/* prévia DM */
.preview-wrap{position:sticky;top:26px}
.preview-label{color:var(--muted);font-size:12px;font-weight:800;letter-spacing:.09em;text-transform:uppercase;margin:0 0 11px;display:flex;align-items:center;gap:8px}
.phone{background:#000;border:1px solid #33261b;border-radius:34px;padding:12px;box-shadow:var(--shadow)}
.phone-screen{background:linear-gradient(180deg,#14100d,#0c0a09);border-radius:25px;overflow:hidden;min-height:480px;display:flex;flex-direction:column}
.dm-head{display:flex;align-items:center;gap:10px;padding:14px 16px;border-bottom:1px solid var(--line)}
.dm-ava{width:36px;height:36px;border-radius:50%;background:linear-gradient(145deg,var(--ember),var(--gold));display:flex;align-items:center;justify-content:center;font-weight:900;color:#fff7ed;font-size:15px}
.dm-head b{font-size:14px;display:block}
.dm-head span{color:var(--muted);font-size:11.5px}
.dm-body{padding:16px 14px;display:flex;flex-direction:column;gap:9px;flex:1}
.bubble{max-width:84%;padding:10px 14px;border-radius:19px;font-size:13.5px;line-height:1.5;white-space:pre-wrap;word-break:break-word;animation:pop .3s ease both}
.bubble.user{align-self:flex-end;background:linear-gradient(145deg,#7c3aed,#db2777);color:#fff;border-bottom-right-radius:6px;font-weight:650}
.bubble.bot{align-self:flex-start;background:var(--surface3);border-bottom-left-radius:6px}
.bubble .link{color:var(--gold);text-decoration:underline}
.dm-btns{display:flex;gap:7px;flex-wrap:wrap;align-self:flex-start;max-width:92%}
.dm-btn{border:1.5px solid var(--ember);color:var(--ember2);background:rgba(255,107,53,.07);border-radius:999px;padding:7px 15px;font-size:13px;font-weight:700}
.dm-link-btns{align-self:flex-start;width:84%;display:grid;gap:2px;margin-top:-6px}
.dm-link-btn{background:var(--surface3);color:#7dd3fc;text-align:center;padding:11px 14px;font-size:13.5px;font-weight:650;border-radius:4px}
.dm-link-btn:last-child{border-radius:4px 4px 19px 19px}
.dm-note{align-self:center;color:var(--muted);font-size:11px;background:var(--surface2);border-radius:999px;padding:4px 12px}
.dm-input{margin:0 14px 14px;border:1px solid var(--line);border-radius:999px;padding:11px 16px;color:var(--muted);font-size:13px}
/* ---------- atendidos ---------- */
.att-row{display:flex;gap:13px;align-items:flex-start;background:var(--surface);border:1px solid var(--line);border-radius:14px;padding:14px 16px;margin-bottom:10px;animation:pop .3s ease both}
.att-ava{width:38px;height:38px;border-radius:50%;background:var(--surface3);color:var(--gold);display:flex;align-items:center;justify-content:center;font-weight:800;flex:none}
.att-row .grow{flex:1;min-width:0}
.att-row .t{font-weight:650;font-size:14.5px}
.att-row .s{color:var(--muted);font-size:12.5px;margin-top:1px}
.pill{font-size:11px;font-weight:800;border-radius:999px;padding:4px 11px;flex:none;text-transform:uppercase;letter-spacing:.04em}
.pill.sent{background:rgba(123,196,127,.15);color:var(--ok)}
.pill.exception{background:rgba(224,101,90,.15);color:var(--bad)}
.pill.gate{background:rgba(217,164,65,.15);color:var(--gold)}
.pill.other{background:var(--surface3);color:var(--muted)}
.section-title{font-size:16px;margin:28px 0 14px;display:flex;align-items:center;gap:9px}
.section-title svg{color:var(--ember)}
/* vazios / toast */
.empty{text-align:center;color:var(--muted);padding:48px 24px;background:var(--surface);border:1px dashed var(--line);border-radius:var(--radius)}
.empty .ic-wrap{width:56px;height:56px;border-radius:18px;background:rgba(255,107,53,.12);color:var(--ember);display:flex;align-items:center;justify-content:center;margin:0 auto 15px}
.empty h3{color:var(--ink);margin:0 0 6px;font-size:17px}
.empty p{margin:0 auto 18px;font-size:14px;max-width:360px;line-height:1.55}
.tpl-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(240px,1fr));gap:12px;margin-bottom:30px}
.tpl{background:var(--surface);border:1px solid var(--line);border-radius:var(--radius);padding:16px;display:flex;flex-direction:column;gap:6px}
.tpl h3{margin:0;font-size:15px}
.tpl .note{color:var(--muted);font-size:12.5px;line-height:1.45;flex:1}
.tpl .meta{display:flex;gap:7px;flex-wrap:wrap;align-items:center}
.tpl .st{font-size:11px;font-weight:700;color:var(--gold);text-transform:uppercase;letter-spacing:.06em}
.howto{background:rgba(255,107,53,.07);border:1px solid rgba(255,107,53,.3);border-radius:var(--radius);padding:14px 18px;margin-bottom:20px;font-size:13.5px;line-height:1.6;color:var(--muted)}
.howto b{color:var(--ink)}
.toast{position:fixed;bottom:26px;left:50%;transform:translate(-50%,16px);background:var(--surface2);border:1px solid var(--ember);color:var(--ink);padding:13px 22px;border-radius:999px;font-size:14.5px;font-weight:600;z-index:60;max-width:92vw;text-align:center;box-shadow:var(--shadow);opacity:0;pointer-events:none;transition:.3s;display:flex;gap:9px;align-items:center}
.toast.show{opacity:1;transform:translate(-50%,0)}
.toast svg{color:var(--ok)}
.skeleton{border-radius:var(--radius);background:linear-gradient(100deg,var(--surface) 40%,var(--surface2) 50%,var(--surface) 60%);background-size:200% 100%;animation:shimmer 1.3s infinite;min-height:120px}
@keyframes shimmer{to{background-position:-200% 0}}
/* ---------- leads e métricas ---------- */
.bar-row{margin-bottom:14px}
.bar-head{display:flex;justify-content:space-between;gap:12px;font-size:14px;margin-bottom:6px}
.bar-head small{color:var(--muted);font-weight:400}
.bar-track{height:10px;background:var(--bg);border:1px solid var(--line);border-radius:999px;overflow:hidden}
.bar-fill{height:100%;background:linear-gradient(90deg,var(--ember),var(--gold));border-radius:999px;transition:width .5s ease}
.metric-note{color:var(--muted);font-size:12.5px;line-height:1.55;margin:10px 0 0}
.tag-exact{background:rgba(123,196,127,.15);color:var(--ok);font-size:11px;font-weight:800;border-radius:999px;padding:3px 9px;white-space:nowrap}
.tag-est{background:rgba(217,164,65,.15);color:var(--gold);font-size:11px;font-weight:800;border-radius:999px;padding:3px 9px;white-space:nowrap}
.mtable-wrap{overflow-x:auto;background:var(--surface);border:1px solid var(--line);border-radius:var(--radius)}
.mtable{border-collapse:collapse;width:100%;font-size:13.5px;min-width:760px}
.mtable th{text-align:left;color:var(--muted);font-size:11.5px;text-transform:uppercase;letter-spacing:.05em;padding:12px 14px;border-bottom:1px solid var(--line)}
.mtable td{padding:12px 14px;border-bottom:1px solid var(--line);vertical-align:top}
.mtable tr:last-child td{border-bottom:0}
.mtable .s{color:var(--muted);font-size:12px}
/* leads da DM: funil, filtros, card rico */
.period-row{display:flex;gap:8px;flex-wrap:wrap;margin:0 0 16px}
.period-btn{background:var(--surface2);border:1px solid var(--line);color:var(--muted);border-radius:999px;padding:8px 16px;font-weight:700;font-size:13.5px;cursor:pointer;transition:.15s}
.period-btn.on{background:linear-gradient(145deg,var(--ember),#ea580c);color:#fff7ed;border-color:transparent}
.lead-filters{display:grid;grid-template-columns:1.4fr 1fr 1fr;gap:10px;margin:0 0 16px}
.lead-filters select,.lead-filters input{padding:10px 13px;font-size:14px;border-radius:11px}
@media(max-width:760px){.lead-filters{grid-template-columns:1fr}}
.lead-card{background:linear-gradient(160deg,var(--surface2),var(--surface));border:1px solid var(--line);border-radius:var(--radius);padding:16px;margin-bottom:12px;animation:pop .3s ease both}
.lead-top{display:flex;gap:13px;align-items:flex-start}
.lead-ava{width:46px;height:46px;border-radius:50%;object-fit:cover;background:var(--surface3);color:var(--gold);display:flex;align-items:center;justify-content:center;font-weight:800;font-size:18px;flex:none}
.lead-name{font-weight:750;font-size:15.5px}
.lead-sub{color:var(--muted);font-size:12.5px;margin-top:1px;line-height:1.5}
.badges{display:flex;gap:6px;flex-wrap:wrap;margin-top:8px}
.badge{font-size:11px;font-weight:800;border-radius:999px;padding:3px 10px;background:var(--bg);border:1px solid var(--line);color:var(--muted)}
.badge.new{color:var(--ok);border-color:rgba(123,196,127,.45)}
.badge.rec{color:var(--gold);border-color:rgba(217,164,65,.45)}
.badge.click{color:#7dd3fc;border-color:rgba(125,211,252,.45)}
.badge.noat{color:var(--bad);border-color:rgba(224,101,90,.4)}
.stage-track{display:flex;gap:4px;margin:14px 0 6px}
.stage-seg{flex:1;height:7px;border-radius:99px;background:var(--bg);border:1px solid var(--line)}
.stage-seg.on{background:linear-gradient(90deg,var(--ember),var(--gold));border-color:transparent}
.stage-labels{display:flex;justify-content:space-between;color:var(--muted);font-size:10.5px;gap:4px}
.stage-labels span{flex:1;text-align:center}
.stage-labels span.on{color:var(--ink);font-weight:700}
@media(max-width:760px){.stage-labels span:nth-child(even){display:none}}
.timeline{margin:12px 0 0;padding:0;list-style:none;border-top:1px dashed var(--line)}
.timeline li{display:flex;gap:10px;padding:7px 0 0;font-size:12.5px;color:var(--muted)}
.timeline li b{color:var(--ink);font-weight:650}
.timeline .when{margin-left:auto;flex:none;font-size:11.5px}
.pill.iniciou{background:var(--surface3);color:var(--muted)}
.pill.respondeu{background:rgba(125,211,252,.15);color:#7dd3fc}
.pill.entregue{background:rgba(217,164,65,.16);color:var(--gold)}
.pill.instalou{background:rgba(123,196,127,.16);color:var(--ok)}
/* ---------- celular ---------- */
@media(max-width:900px){
  .builder{grid-template-columns:1fr}
  .preview-wrap{position:static;order:2}
  .home-grid{grid-template-columns:1fr}
}
@media(max-width:760px){
  aside{inset:auto 0 0 0;width:auto;flex-direction:row;align-items:center;padding:8px 6px calc(8px + env(safe-area-inset-bottom));border-right:0;border-top:1px solid var(--line);gap:2px}
  aside .logo,.side-foot{display:none}
  .nav-btn{flex-direction:column;gap:3px;padding:7px 4px;font-size:10.5px;border-radius:11px;flex:1;align-items:center;text-align:center}
  .nav-btn .count{display:none}
  .nav-btn.on:before{display:none}
  .nav-new{margin:0;flex:none;width:52px;height:52px;border-radius:50%;padding:0;transform:translateY(-12px)}
  .nav-new span{display:none}
  main{margin-left:0;padding:22px 16px 118px}
  .view-head h2{font-size:23px}
  .posts-grid{grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:11px}
  .save-bar{bottom:96px}
  .toast{bottom:104px}
  .stats{grid-template-columns:1fr 1fr}
}
@media(prefers-reduced-motion:reduce){*{animation:none!important;transition:none!important}}
</style></head><body>

<div id="login" hidden>
  <div class="login-card">
    <div class="logo"><div class="logo-mark">P</div>
      <div><div class="logo-name">Automatizador <span>de Vendas</span></div>
      <div class="logo-sub">Paleo 🦴 teu Instagram, tuas regras</div></div></div>
    <label class="f" for="pw">Senha do painel</label>
    <input type="password" id="pw" autocomplete="current-password" placeholder="••••••••">
    <p style="margin:18px 0 0"><button class="btn" id="loginBtn" style="width:100%;padding:14px">Entrar no painel</button></p>
    <p id="loginErr" style="color:var(--bad);font-size:13.5px;min-height:18px;margin:12px 0 0"></p>
  </div>
</div>

<div id="app" hidden>
<aside>
  <div class="logo"><div class="logo-mark">P</div>
    <div><div class="logo-name">Automatizador <span>de Vendas</span></div>
    <div class="logo-sub">Paleo 🦴</div></div></div>
  <button class="nav-btn on" data-view="home"></button>
  <button class="nav-btn" data-view="autos"></button>
  <button class="nav-btn nav-new" data-view="new"></button>
  <button class="nav-btn" data-view="posts"></button>
  <button class="nav-btn" data-view="attended"></button>
  <div class="side-foot"><span id="sideStats">carregando…</span><br><button id="logoutBtn">Sair do painel</button></div>
</aside>
<main>
  <section class="view" id="view-home">
    <div class="view-head"><div><h2>Fala, Junior 🦴</h2><p id="homeSub">Teu automatizador de vendas trabalhando sozinho.</p></div>
      <button class="btn" data-goto="new" id="homeNewBtn"></button></div>
    <div class="stats" id="statCards"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
    <div class="home-grid">
      <div class="panel"><h3 id="homeAutosTitle"></h3><div id="homeAutos"></div></div>
      <div class="panel"><h3 id="homeQuickTitle"></h3><div class="quick" id="quickActions"></div></div>
    </div>
  </section>

  <section class="view" id="view-autos" hidden>
    <div class="view-head"><div><h2>Automações</h2><p>Palavra-chave comentada ou enviada vira DM na hora.</p></div>
      <div class="search" id="searchWrap"><input type="text" id="autoSearch" placeholder="Buscar automação ou palavra-chave…"></div></div>
    <h3 class="section-title" style="margin-top:0">Modelos prontos</h3>
    <p style="color:var(--muted);font-size:13px;margin:-8px 0 14px">Um toque duplica pra tua lista, pausado. Edita a frase ou o botão e liga no post que quiseres.</p>
    <div class="tpl-grid" id="tplGrid"><div class="skeleton"></div></div>
    <h3 class="section-title">Minhas automações</h3>
    <div id="autosList"><div class="skeleton"></div></div>
  </section>

  <section class="view" id="view-posts" hidden>
    <div class="view-head"><div><h2>Posts e stories</h2><p>A dinâmica: publicaste o conteúdo, vens aqui, tocas no post e ligas a automação só nele.</p></div></div>
    <div class="howto"><b>1.</b> Publica o post ou story &nbsp;·&nbsp; <b>2.</b> Toca nele aqui &nbsp;·&nbsp; <b>3.</b> Liga a palavra-chave naquele post. Nos outros, nada muda.</div>
    <div id="storiesWrap"></div>
    <div class="posts-grid" id="postsGrid"><div class="skeleton"></div><div class="skeleton"></div><div class="skeleton"></div></div>
  </section>

  <section class="view" id="view-new" hidden><div id="editor"></div></section>

  <section class="view" id="view-attended" hidden>
    <div class="view-head"><div><h2>Leads e métricas</h2><p>Gatilhos, entregas, conversão de funil, leads com contato e anúncios — e quem subiu pra ti.</p></div>
      <button class="btn ghost small" data-action="refresh-metrics">Atualizar</button></div>
    <div id="metricsWrap"><div class="skeleton"></div></div>
    <div id="leadsWrap"></div>
    <div id="adsWrap"></div>
    <h3 class="section-title">Atendidos recentes</h3>
    <div id="attendedList"><div class="skeleton"></div></div>
    <h3 class="section-title" id="excTitle"></h3>
    <div id="exceptionsList"></div>
  </section>
</main>
</div>

<div id="sheetWrap"></div>
<div id="modalWrap"></div>
<div class="toast" id="toast"></div>

<script>
var state={automations:[],mediaOverrides:{},media:[],stories:[],stats:{sent:0,exceptions:0},attended:[],exceptions:[],templates:[],metrics:null,leads:[],dmLeads:[],dmSummary:null,dmDays:30,dmQ:"",dmStatus:"",dmFlow:"",metricsLoaded:false,view:"home",search:"",editorId:null,loaded:false};
function $(id){return document.getElementById(id)}
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,function(c){return{"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]})}
/* ícones SVG (traço, currentColor) */
var ICONS={
 home:'<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/><path d="M9.5 21v-6h5v6"/>',
 zap:'<path d="M13 2 4.5 13.5H11L9.5 22 19 10h-6.5L13 2z"/>',
 grid:'<rect x="3" y="3" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="2"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="2"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="2"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 users:'<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.8-3.4 3.4-5 6.5-5s5.7 1.6 6.5 5"/><path d="M16 5.2a3.5 3.5 0 0 1 0 5.9M18.5 15.4c1.6.7 2.7 2.2 3.1 4.6"/>',
 search:'<circle cx="11" cy="11" r="7"/><path d="m20.5 20.5-4.6-4.6"/>',
 comment:'<path d="M21 12a8 8 0 0 1-8 8H4l-1 1V12a8 8 0 0 1 8-8h2a8 8 0 0 1 8 8z"/>',
 story:'<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="3.5"/>',
 mention:'<circle cx="12" cy="12" r="4"/><path d="M16 12v1.5a2.5 2.5 0 0 0 5 0V12a9 9 0 1 0-3.5 7.1"/>',
 send:'<path d="M21 3 10.5 13.5"/><path d="M21 3 14 21l-3.5-7.5L3 10 21 3z"/>',
 edit:'<path d="M16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4.2 1.2L5 16 16.5 4.5z"/>',
 copy:'<rect x="9" y="9" width="12" height="12" rx="2.5"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>',
 trash:'<path d="M4 7h16M9 7V4h6v3M6.5 7l1 13h9l1-13M10 11v6M14 11v6"/>',
 chev:'<path d="m6 9 6 6 6-6"/>',
 check:'<path d="m4.5 12.5 5 5 10-11"/>',
 alert:'<path d="M12 3 2.5 20h19L12 3z"/><path d="M12 10v4.5M12 17.6v.1"/>',
 heart:'<path d="M12 20.5S3.5 15.4 3.5 9.3A4.6 4.6 0 0 1 12 6.6a4.6 4.6 0 0 1 8.5 2.7c0 6.1-8.5 11.2-8.5 11.2z"/>',
 play:'<path d="M7 4.5v15l13-7.5-13-7.5z"/>',
 shield:'<path d="M12 3 5 5.8v5.4c0 4.6 3 7.7 7 9.3 4-1.6 7-4.7 7-9.3V5.8L12 3z"/><path d="m9 11.6 2.2 2.2 4-4.3"/>',
 gift:'<rect x="3.5" y="8" width="17" height="4"/><path d="M5.5 12v9h13v-9M12 8v13M12 8s-4.5.2-4.5-2.3C7.5 3.4 12 3.8 12 8zM12 8s4.5.2 4.5-2.3C16.5 3.4 12 3.8 12 8z"/>',
 key:'<circle cx="8" cy="15" r="4.5"/><path d="m11.3 11.7 8.2-8.2M17 6l3 3M14 9l2.5 2.5"/>',
 back:'<path d="M19 12H5M11 6l-6 6 6 6"/>',
 ext:'<path d="M14 4h6v6M20 4 11 13M9 5H6a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2v-3"/>',
 eye:'<path d="M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z"/><circle cx="12" cy="12" r="3"/>'
};
function icon(name,cls){return '<svg class="ic '+(cls||"")+'" viewBox="0 0 24 24" aria-hidden="true">'+ICONS[name]+'</svg>'}
var ORIGINS={comment:{label:"Comentário",icon:"comment"},story_reply:{label:"Resposta a story",icon:"story"},story_mention:{label:"Menção em story",icon:"mention"},dm:{label:"DM",icon:"send"}};
var toastTimer=null;
function toast(m){var t=$("toast");t.innerHTML=icon("check","sm")+esc(m);t.classList.add("show");clearTimeout(toastTimer);toastTimer=setTimeout(function(){t.classList.remove("show")},3400)}
async function api(path,opts){
  var r=await fetch(path,opts||{});
  if(r.status===401){showLogin();throw new Error("sessão expirada")}
  var d=await r.json().catch(function(){return{}});
  if(!r.ok)throw new Error(d.error||("erro "+r.status));
  return d;
}
function jsonOpts(method,body){return{method:method,headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}}
function showLogin(){$("app").hidden=true;$("login").hidden=false;setTimeout(function(){$("pw").focus()},60)}
function showApp(){$("login").hidden=true;$("app").hidden=false}
$("loginBtn").onclick=async function(){
  var b=$("loginBtn");b.disabled=true;b.textContent="Entrando…";
  try{await api("/api/admin/login",jsonOpts("POST",{password:$("pw").value}));$("loginErr").textContent="";showApp();load();}
  catch(e){$("loginErr").textContent="Senha não confere. Tenta de novo."}
  b.disabled=false;b.textContent="Entrar no painel";
};
$("pw").addEventListener("keydown",function(e){if(e.key==="Enter")$("loginBtn").click()});
$("logoutBtn").onclick=async function(){try{await api("/api/admin/logout",{method:"POST"})}catch(e){}showLogin()};

/* ---------- navegação ---------- */
var NAV=[["home","home","Início"],["autos","zap","Automações"],["new","plus","Nova"],["posts","grid","Posts"],["attended","users","Leads e métricas"]];
function paintNav(){
  document.querySelectorAll(".nav-btn").forEach(function(b){
    var n=NAV.find(function(x){return x[0]===b.dataset.view});
    var extra="";
    if(b.dataset.view==="autos")extra='<span class="count">'+state.automations.filter(function(a){return a.enabled}).length+'</span>';
    if(b.dataset.view==="attended"&&state.stats.exceptions)extra='<span class="count">'+state.stats.exceptions+'</span>';
    b.innerHTML=icon(n[1])+"<span>"+(b.dataset.view==="new"?"Nova automação":n[2])+"</span>"+extra;
    b.classList.toggle("on",state.view===b.dataset.view);
  });
  $("homeNewBtn").innerHTML=icon("plus","sm")+"Nova automação";
  if(!$("searchWrap").querySelector("svg"))$("searchWrap").insertAdjacentHTML("afterbegin",icon("search","sm"));
  $("homeAutosTitle").innerHTML=icon("zap")+"Automações";
  $("homeQuickTitle").innerHTML=icon("send")+"Atalhos rápidos";
  $("excTitle").innerHTML=icon("alert")+"Exceções — precisam de ti";
}
function showView(v){
  state.view=v;
  ["home","autos","posts","new","attended"].forEach(function(t){$("view-"+t).hidden=t!==v});
  paintNav();window.scrollTo({top:0});
  if(v==="attended"&&!state.metricsLoaded)loadMetrics();
}
document.addEventListener("click",function(e){
  var nav=e.target.closest(".nav-btn");if(nav){if(nav.dataset.view==="new")renderEditor(null);showView(nav.dataset.view);return}
  var go=e.target.closest("[data-goto]");if(go){if(go.dataset.goto==="new")renderEditor(null);showView(go.dataset.goto);return}
});

/* ---------- estado / regras ---------- */
function effectiveOn(auto,mediaId){
  var ov=(state.mediaOverrides[mediaId]||{})[auto.id];
  if(typeof ov==="boolean")return ov;
  if(!auto.enabled)return false;
  if(auto.scope&&auto.scope.mode==="selected")return auto.scope.mediaIds.indexOf(String(mediaId))>=0;
  return true;
}
function activeForMedia(m){return state.automations.filter(function(a){return effectiveOn(a,m.id)})}
function findMedia(id){return state.media.concat(state.stories).find(function(m){return String(m.id)===String(id)})}
function mediaKind(m){if(state.stories.indexOf(m)>=0)return"Story";return m.media_product_type==="REELS"?"Reel":"Post"}

/* ---------- início ---------- */
function renderHome(){
  var ativas=state.automations.filter(function(a){return a.enabled}).length;
  var postsOn=state.media.concat(state.stories).filter(function(m){return activeForMedia(m).length}).length;
  var cards=[
    ["zap","",ativas,"automações ligadas"],
    ["send","ok",state.stats.sent,"DMs enviadas pelo robô"],
    ["grid","gold",postsOn,"posts/stories com automação"],
    ["alert","bad",state.stats.exceptions,"exceções pra revisar"]
  ];
  $("statCards").innerHTML=cards.map(function(c,i){
    return '<div class="stat '+c[1]+'" style="animation-delay:'+(i*70)+'ms"><div class="ic-wrap">'+icon(c[0])+'</div><b>'+c[2]+'</b><span>'+c[3]+'</span></div>';
  }).join("");
  $("homeSub").textContent=ativas?ativas+" automação(ões) trabalhando agora no teu Instagram.":"Nenhuma automação ligada — cria a primeira 🦴";
  $("sideStats").textContent=ativas+" automação(ões) ligada(s) · "+state.stats.sent+" DM(s) enviada(s)";
  $("homeAutos").innerHTML=state.automations.length?state.automations.map(function(a){
    return '<div class="mini-row"><span class="dot '+(a.enabled?"on":"")+'"></span><div class="grow"><div class="t">'+esc(a.name)+'</div>'+
    '<div class="s">palavra-chave <b style="color:var(--ember)">'+esc(a.keyword)+'</b>'+(a.followGateOptOut!==true?" · com convite de seguidor (suave)":"")+'</div></div>'+
    '<label class="sw mini"><input type="checkbox" class="auto-toggle" data-auto="'+esc(a.id)+'" '+(a.enabled?"checked":"")+'><i></i></label></div>';
  }).join(""):emptyHtml("zap","Nenhuma automação ainda","Cria a primeira e o robô começa a responder por ti.","new","Criar automação");
  var quick=[
    ["new","plus","Nova automação","Funil com gatilho, convite suave e entrega"],
    ["posts","grid","Ligar/desligar por post","Escolhe onde cada automação vale"],
    ["attended","users","Leads e métricas","Gatilhos, conversão, leads e anúncios"]
  ];
  $("quickActions").innerHTML=quick.map(function(q){
    return '<button data-goto="'+q[0]+'">'+icon(q[1])+'<span>'+q[2]+'<small>'+q[3]+'</small></span></button>';
  }).join("");
}
function emptyHtml(ic,title,text,goto,btn){
  return '<div class="empty"><div class="ic-wrap">'+icon(ic)+'</div><h3>'+esc(title)+'</h3><p>'+esc(text)+'</p>'+
  (goto?'<button class="btn" data-goto="'+goto+'">'+icon("plus","sm")+esc(btn)+'</button>':"")+'</div>';
}

/* ---------- modelos prontos ---------- */
var TPL_STATUS={pronto:"",teste:"em teste",aguardando:"aguardando ativação",futuro:"em preparação"};
function renderTemplates(){
  var g=$("tplGrid");if(!g)return;
  g.innerHTML=state.templates.length?state.templates.map(function(t){
    return '<article class="tpl"><h3>'+esc(t.name)+'</h3><div class="note">'+esc(t.note||"")+'</div>'+
    '<div class="meta"><span class="chip kw">'+esc(t.keyword)+'</span>'+
    ((t.requireFollow||t.followGateOptOut!==true)?'<span class="chip gold">convite de seguidor (suave)</span>':"")+
    (t.funnel?'<span class="chip">funil: '+esc(t.funnel.stage)+(t.funnel.nextKeywords.length?" → "+esc(t.funnel.nextKeywords.join("/")):"")+'</span>':"")+
    (TPL_STATUS[t.status]?'<span class="st">'+TPL_STATUS[t.status]+'</span>':"")+'</div>'+
    '<button class="btn small ghost use-tpl" data-tpl="'+esc(t.id)+'" style="margin-top:8px">'+icon("copy","sm")+'Usar modelo</button></article>';
  }).join(""):'<p style="color:var(--muted);font-size:13px">Modelos indisponíveis agora.</p>';
}
async function useTemplate(id){
  try{
    var a=await api("/api/admin/templates/"+encodeURIComponent(id)+"/use",{method:"POST"});
    toast("Modelo duplicado e pausado: "+a.name+" 🦴 Edita e liga no post");
    await load();
  }catch(e){toast(e.message)}
}

/* ---------- automações ---------- */
function renderAutos(){
  var q=state.search.toLowerCase();
  var list=state.automations.filter(function(a){return !q||(a.name+" "+a.keyword).toLowerCase().indexOf(q)>=0});
  if(!state.automations.length){$("autosList").innerHTML=emptyHtml("zap","Nenhuma automação ainda","Cria a primeira: a pessoa comenta a palavra-chave e recebe a DM com teu link, sozinha.","new","Criar automação");return}
  if(!list.length){$("autosList").innerHTML=emptyHtml("search","Nada com esse nome","Tenta outra palavra ou limpa a busca.");return}
  $("autosList").innerHTML=list.map(function(a,i){
    var scope=a.scope&&a.scope.mode==="selected"?("só em "+a.scope.mediaIds.length+" post(s)"):"todos os posts";
    var chips='<span class="chip kw">'+icon("key","sm")+esc(a.keyword)+'</span>'+
      '<span class="chip">'+scope+'</span>'+
      (a.followGateOptOut!==true?'<span class="chip gold">convite de seguidor (suave)</span>':"")+
      (automationLinkButtons(a).length?'<span class="chip">'+automationLinkButtons(a).length+' botão(ões)</span>':"");
    return '<article class="auto-card '+(a.enabled?"":"off")+'" style="animation-delay:'+(i*60)+'ms">'+
    '<div class="auto-top"><div class="auto-ava">'+icon("zap")+'</div><div class="grow"><h3>'+esc(a.name)+'</h3>'+
    '<span class="status-txt">'+(a.enabled?"● Ativa agora":"○ Pausada")+'</span></div>'+
    '<label class="sw"><input type="checkbox" class="auto-toggle" data-auto="'+esc(a.id)+'" '+(a.enabled?"checked":"")+'><i></i></label></div>'+
    '<div class="chips">'+chips+'</div>'+
    '<div class="auto-actions"><button class="btn small edit-auto" data-auto="'+esc(a.id)+'">'+icon("edit","sm")+'Editar fluxo</button>'+
    '<button class="icon-btn dup-auto" data-auto="'+esc(a.id)+'">'+icon("copy","sm")+'Duplicar</button>'+
    '<button class="icon-btn danger del-auto" data-auto="'+esc(a.id)+'">'+icon("trash","sm")+'Excluir</button></div></article>';
  }).join("");
}
$("autoSearch").addEventListener("input",function(e){state.search=e.target.value;renderAutos()});

/* ---------- posts ---------- */
function renderPosts(){
  $("storiesWrap").innerHTML=state.stories.length?
    '<h3 class="section-title" style="margin-top:0">'+icon("story")+'Stories ativos agora</h3><div class="stories-row">'+
    state.stories.map(function(m){
      var thumb=m.thumbnail_url||m.media_url||"";
      var n=activeForMedia(m).length;
      return '<button class="story-item" data-media-card="'+esc(m.id)+'"><div class="story-ring">'+
      (thumb?'<img loading="lazy" src="'+esc(thumb)+'" alt="">':"")+'</div>'+(n?n+" automação(ões)":"sem automação")+'</button>';
    }).join("")+"</div>":"";
  $("postsGrid").innerHTML=state.media.length?state.media.map(function(m,i){
    var thumb=m.thumbnail_url||m.media_url||"";
    var n=activeForMedia(m).length;
    var date=m.timestamp?new Date(m.timestamp).toLocaleDateString("pt-BR",{day:"2-digit",month:"short"}):"";
    return '<button class="post-card" data-media-card="'+esc(m.id)+'" style="animation-delay:'+(i*40)+'ms">'+
    '<div class="post-thumb">'+(thumb?'<img loading="lazy" src="'+esc(thumb)+'" alt="">':"")+
    '<span class="post-kind">'+icon(m.media_product_type==="REELS"?"play":"grid","sm")+mediaKind(m)+'</span>'+
    '<span class="post-count '+(n?"":"zero")+'">'+icon("zap","sm")+n+'</span></div>'+
    '<div class="post-body"><div class="post-cap">'+esc(m.caption||"Sem legenda")+'</div>'+
    '<div class="post-meta"><span>'+icon("heart","sm")+(m.like_count||0)+'</span><span>'+icon("comment","sm")+(m.comments_count||0)+'</span><span>'+date+'</span></div></div></button>';
  }).join(""):'<div style="grid-column:1/-1">'+emptyHtml("grid","Nenhum post retornado","A API do Instagram não devolveu posts agora. Tenta recarregar em instantes.")+"</div>";
}
function openSheet(mediaId){
  var m=findMedia(mediaId);if(!m)return;
  var thumb=m.thumbnail_url||m.media_url||"";
  var rows=state.automations.map(function(a){
    var on=effectiveOn(a,m.id);
    return '<div class="toggle-row"><div class="auto-ava" style="width:40px;height:40px;border-radius:12px">'+icon("zap","sm")+'</div>'+
    '<div class="grow"><div class="t">'+esc(a.name)+'</div><div class="s">palavra-chave <b>'+esc(a.keyword)+'</b>'+(a.enabled?"":" · automação pausada no geral")+'</div></div>'+
    '<label class="sw"><input type="checkbox" class="media-toggle" data-media="'+esc(m.id)+'" data-auto="'+esc(a.id)+'" '+(on?"checked":"")+'><i></i></label></div>';
  }).join("");
  $("sheetWrap").innerHTML='<div class="overlay" id="sheetOverlay"><div class="sheet" role="dialog" aria-label="Automações deste post">'+
  '<div class="sheet-grip"></div><div class="sheet-head">'+(thumb?'<img src="'+esc(thumb)+'" alt="">':"")+
  '<div><h3>'+mediaKind(m)+' · automações aqui</h3><p>'+esc(m.caption||"Sem legenda")+'</p></div></div>'+
  (rows||'<p style="color:var(--muted)">Nenhuma automação criada ainda.</p>')+
  '<p style="color:var(--muted);font-size:13px;line-height:1.55">Desligar aqui vale <b style="color:var(--ink)">só neste '+mediaKind(m).toLowerCase()+'</b> — nos outros posts a automação segue como está.</p>'+
  '<div style="display:flex;gap:10px;margin-top:6px"><button class="btn ghost" id="sheetClose" style="flex:1">Fechar</button>'+
  (m.permalink?'<a class="btn ghost" style="flex:1;text-decoration:none" target="_blank" rel="noopener" href="'+esc(m.permalink)+'">'+icon("ext","sm")+'Abrir no Instagram</a>':"")+
  '</div></div></div>';
  $("sheetClose").onclick=closeSheet;
  $("sheetOverlay").addEventListener("click",function(e){if(e.target.id==="sheetOverlay")closeSheet()});
}
function closeSheet(){$("sheetWrap").innerHTML=""}

/* ---------- ações automação ---------- */
async function toggleAuto(id,on){
  try{await api("/api/admin/automations/"+encodeURIComponent(id),jsonOpts("PATCH",{enabled:on}));
    var a=state.automations.find(function(x){return x.id===id});if(a)a.enabled=on;
    renderHome();renderAutos();renderPosts();paintNav();toast(on?"Automação ligada 🦴":"Automação pausada");}
  catch(e){toast(e.message);load();}
}
async function toggleMedia(mediaId,autoId,on){
  try{state.mediaOverrides=await api("/api/admin/media/"+encodeURIComponent(mediaId)+"/automations/"+encodeURIComponent(autoId),jsonOpts("PUT",{enabled:on}));
    renderHome();renderPosts();toast(on?"Ligada neste post 🦴":"Desligada neste post");}
  catch(e){toast(e.message);load();}
}
async function duplicateAuto(id){
  var a=state.automations.find(function(x){return x.id===id});if(!a)return;
  var base=a.id+"-copia",newId=base,n=2;
  while(state.automations.some(function(x){return x.id===newId})){newId=base+"-"+n;n++}
  var copy=JSON.parse(JSON.stringify(a));
  copy.id=newId;copy.name=a.name+" (cópia)";copy.enabled=false;
  try{await api("/api/admin/automations",jsonOpts("POST",copy));toast("Duplicada e pausada — edita e liga quando quiser");load();}
  catch(e){toast(e.message)}
}
function confirmDelete(id){
  var a=state.automations.find(function(x){return x.id===id});if(!a)return;
  $("modalWrap").innerHTML='<div class="overlay modal-wrap" id="modalOverlay"><div class="modal" role="alertdialog">'+
  '<div class="ic-wrap">'+icon("trash")+'</div><h3>Excluir “'+esc(a.name)+'”?</h3>'+
  '<p>O robô para de responder à palavra-chave <b style="color:var(--ember)">'+esc(a.keyword)+'</b> e o fluxo some do painel. Quem já foi atendido continua registrado.</p>'+
  '<div class="row-btns"><button class="btn ghost" id="modalCancel">Cancelar</button>'+
  '<button class="btn danger" id="modalConfirm" style="background:rgba(224,101,90,.12)">Excluir</button></div></div></div>';
  $("modalCancel").onclick=function(){$("modalWrap").innerHTML=""};
  $("modalOverlay").addEventListener("click",function(e){if(e.target.id==="modalOverlay")$("modalWrap").innerHTML=""});
  $("modalConfirm").onclick=async function(){
    try{await api("/api/admin/automations/"+encodeURIComponent(id),{method:"DELETE"});
      $("modalWrap").innerHTML="";toast("Automação excluída");load();}
    catch(e){toast(e.message)}
  };
}
document.addEventListener("change",function(e){
  var t=e.target;if(!t.classList)return;
  if(t.classList.contains("media-toggle"))toggleMedia(t.dataset.media,t.dataset.auto,t.checked);
  else if(t.classList.contains("auto-toggle"))toggleAuto(t.dataset.auto,t.checked);
  else if(t.id==="f-requireFollow")syncGateDim();
  else if(t.id==="f-scope")syncScopeList();
});
document.addEventListener("click",function(e){
  if(e.target.id==="addLinkBtn"){
    var wrap=$("linkBtns");
    if(wrap&&wrap.querySelectorAll(".link-btn-row").length<3){
      wrap.insertAdjacentHTML("beforeend",linkBtnRow());
      syncAddLinkBtn();renderPreview();
      var rows=wrap.querySelectorAll(".lb-title");rows[rows.length-1].focus();
    }
    return;
  }
  var rm=e.target.closest(".rm-link-btn");
  if(rm){rm.closest(".link-btn-row").remove();syncAddLinkBtn();renderPreview();return}
  var tpl=e.target.closest(".use-tpl");if(tpl){useTemplate(tpl.dataset.tpl);return}
  var card=e.target.closest("[data-media-card]");if(card){openSheet(card.dataset.mediaCard);return}
  var t=e.target.closest(".edit-auto,.dup-auto,.del-auto,.node-head");if(!t)return;
  if(t.classList.contains("edit-auto")){renderEditor(state.automations.find(function(x){return x.id===t.dataset.auto}));showView("new")}
  else if(t.classList.contains("dup-auto"))duplicateAuto(t.dataset.auto);
  else if(t.classList.contains("del-auto"))confirmDelete(t.dataset.auto);
  else if(t.classList.contains("node-head")){
    var node=t.closest(".node"),was=node.classList.contains("open");
    document.querySelectorAll(".node").forEach(function(x){x.classList.remove("open")});
    if(!was)node.classList.add("open");
  }
});
document.addEventListener("input",function(e){
  if(e.target.closest&&e.target.closest("#editor"))renderPreview();
});
document.addEventListener("keydown",function(e){if(e.key==="Escape"){closeSheet();$("modalWrap").innerHTML=""}});

/* ---------- construtor de fluxo ---------- */
var editorOriginal=null;
function fieldVal(id){var el=$(id);return el?el.value:""}
/* botões de link da entrega: até 3, título + URL https */
function linkBtnRow(b){
  b=b||{title:"",url:""};
  return '<div class="link-btn-row"><input type="text" class="lb-title" maxlength="20" placeholder="Texto do botão" value="'+esc(b.title||"")+'">'+
  '<input type="url" class="lb-url" placeholder="https://…" value="'+esc(b.url||"")+'">'+
  '<button type="button" class="rm rm-link-btn" title="Remover botão" aria-label="Remover botão">×</button></div>';
}
function automationLinkButtons(a){
  if(!a)return[];
  var d=a.delivery||{};
  if(d.buttons&&d.buttons.length)return d.buttons;
  if(a.linkButtons&&a.linkButtons.length)return a.linkButtons;
  if(d.url||d.link)return[{title:d.buttonTitle||d.title||"",url:d.url||d.link}];
  if(a.linkButton)return[a.linkButton];
  if(a.button)return[a.button];
  return[];
}
function collectLinkButtons(){
  return Array.prototype.map.call(document.querySelectorAll(".link-btn-row"),function(r){
    return{title:r.querySelector(".lb-title").value.trim(),url:r.querySelector(".lb-url").value.trim()};
  }).filter(function(b){return b.title||b.url});
}
function syncAddLinkBtn(){
  var btn=$("addLinkBtn");if(!btn)return;
  var n=document.querySelectorAll(".link-btn-row").length;
  btn.disabled=n>=3;
  btn.textContent=n>=3?"Máximo de 3 botões (limite do Instagram)":"+ Adicionar botão de link";
}
function renderEditor(a){
  editorOriginal=a||null;
  a=a||{id:"",name:"",keyword:"",match:"contains",origins:["comment","story_reply","dm"],enabled:true,oncePerPerson:true,requireFollow:true,
    messages:{comment:"",dm:"",story_reply:""},gate:{},scope:{mode:"all",mediaIds:[]}};
  state.editorId=a.id||null;
  var g=a.gate||{};
  function originPill(o){var m=ORIGINS[o];return '<label class="check-pill"><input type="checkbox" class="f-origin" value="'+o+'" '+(a.origins.indexOf(o)>=0?"checked":"")+'>'+icon(m.icon,"sm")+m.label+'</label>'}
  var mediaChecks=state.media.map(function(m){
    var sel=a.scope&&a.scope.mediaIds.indexOf(String(m.id))>=0;
    var thumb=m.thumbnail_url||m.media_url||"";
    return '<label><input type="checkbox" class="f-media" value="'+esc(m.id)+'" '+(sel?"checked":"")+'>'+
      (thumb?'<img loading="lazy" src="'+esc(thumb)+'" alt="">':"")+'<span>'+esc((m.caption||"Post sem legenda").slice(0,70))+'</span></label>';
  }).join("");
  function node(num,ic,title,sub,body,open,dim){
    return '<div class="node '+(open?"open":"")+(dim?" dim":"")+'" id="node-'+num+'">'+
    '<button class="node-head" type="button"><span class="node-num">'+icon(ic)+'</span>'+
    '<span class="grow"><h4>'+num+" · "+title+'</h4><p>'+sub+'</p></span>'+icon("chev","chev")+'</button>'+
    '<div class="node-body">'+body+'</div></div>';
  }
  var gateOff=a.followGateOptOut===true;
  $("editor").innerHTML=
  '<div class="view-head"><div><button class="icon-btn" data-goto="autos" style="margin-bottom:12px">'+icon("back","sm")+'Automações</button>'+
  '<h2>'+(a.id?"Editar fluxo":"Nova automação")+'</h2><p>Quatro blocos, de cima pra baixo — igual a conversa acontece.</p></div></div>'+
  '<div class="builder"><div><div class="flow">'+
  node(1,"key","Gatilho","A palavra que dispara tudo",
    '<label class="f">Nome interno</label><input type="text" id="f-name" value="'+esc(a.name)+'" placeholder="Ex.: EU QUERO → link grátis">'+
    '<label class="f">Palavra-chave</label><input type="text" id="f-keyword" value="'+esc(a.keyword)+'" placeholder="EU QUERO" style="font-weight:800;letter-spacing:.03em">'+
    '<label class="f">Correspondência</label><select id="f-match"><option value="contains"'+(a.match!=="exact"?" selected":"")+'>Contém a palavra (ex.: “eu querooo”)</option><option value="exact"'+(a.match==="exact"?" selected":"")+'>Exatamente a palavra</option></select>'+
    '<label class="f">Onde a pessoa pode mandar</label><div class="checks">'+originPill("comment")+originPill("story_reply")+originPill("story_mention")+originPill("dm")+'</div>'+
    '<label class="f">Vale para quais posts</label><select id="f-scope"><option value="all"'+(!a.scope||a.scope.mode!=="selected"?" selected":"")+'>Todos os posts e stories</option><option value="selected"'+(a.scope&&a.scope.mode==="selected"?" selected":"")+'>Só posts selecionados</option></select>'+
    '<div class="media-pick" id="f-media-list"'+(a.scope&&a.scope.mode==="selected"?"":' style="display:none"')+'>'+(mediaChecks||'<p style="color:var(--muted);font-size:13px">Posts ainda carregando…</p>')+'</div>',
    true,false)+
  '<div class="connector"></div>'+
  node(2,"send","Convite de seguidor (suave)","Entrega nunca retida por follow",
    '<div class="switch-line" style="margin-top:16px"><div class="grow"><div class="t">Convite de seguidor (suave)</div>'+
    '<div class="s">Quem segue recebe sem convite. Quem não segue recebe igual, com convite suave no fim e caminho alternativo no link da bio. Desligar aqui vale só pra esta automação.</div></div>'+
    '<label class="sw"><input type="checkbox" id="f-requireFollow" '+(a.followGateOptOut!==true?"checked":"")+'><i></i></label></div>'+
    '<label class="f">Mensagem de abertura</label><textarea id="f-opening">'+esc(g.openingMessage||"Fala! 🦴 Aqui está o que pediste.")+'</textarea>'+
    '<label class="f">Texto do botão</label><input type="text" id="f-btn" maxlength="20" value="'+esc(g.buttonTitle||"Quero o link")+'">',
    false,false)+
  '<div class="connector"></div>'+
  node(3,"shield","Convite suave","Depois da entrega, sem pedágio",
    '<label class="f">Convite pra quem ainda não segue</label><textarea id="f-followPrompt">'+esc(g.followPrompt||"Se quiser acompanhar, segue o perfil 🦴 Também está no link da bio.")+'</textarea>'+
    '<label class="f">Botão legado “quero acompanhar”</label><input type="text" id="f-btnYes" maxlength="20" value="'+esc(g.alreadyFollowedButton||"Quero acompanhar")+'">'+
    '<label class="f">Botão legado “agora não”</label><input type="text" id="f-btnLater" maxlength="20" value="'+esc(g.willFollowButton||"Agora não")+'">'+
    '<label class="f">Resposta legada (botões antigos)</label><textarea id="f-willFollow">'+esc(g.willFollowMessage||"Beleza 🦴 O conteúdo já está aqui, sem pedágio. Também está no link da bio.")+'</textarea>',
    false,gateOff)+
  '<div class="connector"></div>'+
  node(4,"gift","Entrega","Mensagem final + botões de link",
    '<label class="f">Mensagem de entrega</label><textarea id="f-msg" style="min-height:170px" placeholder="Aqui está o que tu pediste 👇">'+esc(a.messages.comment||a.messages.dm||a.messages.story_reply||"")+'</textarea>'+
    '<label class="f">Botões de link (até 3)</label><div class="link-btns" id="linkBtns">'+automationLinkButtons(a).map(linkBtnRow).join("")+'</div>'+
    '<button type="button" class="btn ghost small add-link-btn" id="addLinkBtn">+ Adicionar botão de link</button>'+
    '<p class="field-hint">Os links vão como botões tocáveis embaixo da mensagem, como nas ferramentas de automação de DM. Sem botão, a entrega é só o texto. Se o Instagram recusar o botão, o robô manda o link no texto — ninguém fica sem receber.</p>'+
    '<div class="switch-line"><div class="grow"><div class="t">Uma vez por pessoa</div><div class="s">Quem já recebeu não recebe de novo.</div></div>'+
    '<label class="sw"><input type="checkbox" id="f-once" '+(a.oncePerPerson?"checked":"")+'><i></i></label></div>'+
    '<div class="switch-line"><div class="grow"><div class="t">Automação ligada</div><div class="s">Desligada, fica salva mas o robô ignora.</div></div>'+
    '<label class="sw"><input type="checkbox" id="f-enabled" '+(a.enabled?"checked":"")+'><i></i></label></div>',
    false,false)+
  '</div>'+
  '<div class="save-bar"><button class="btn ghost" data-goto="autos">Cancelar</button>'+
  '<button class="btn" id="saveAuto">'+icon("check","sm")+(a.id?"Salvar fluxo":"Criar automação")+'</button></div></div>'+
  '<div class="preview-wrap"><p class="preview-label">'+icon("eye","sm")+'Prévia — como a pessoa recebe</p><div id="dmPreview"></div></div></div>';
  $("saveAuto").onclick=saveEditor;
  syncAddLinkBtn();
  renderPreview();
}
function syncGateDim(){
  var off=!$("f-requireFollow").checked;
  ["node-2","node-3"].forEach(function(id){var n=$(id);if(n)n.classList.toggle("dim",off&&id==="node-3")});
  renderPreview();
}
function syncScopeList(){
  var list=$("f-media-list");if(list)list.style.display=$("f-scope").value==="selected"?"grid":"none";
}
function linkify(text){
  return esc(text).replace(/(https?:\\/\\/[^\\s]+)/g,'<span class="link">$1</span>');
}
function renderPreview(){
  var wrap=$("dmPreview");if(!wrap)return;
  var kw=fieldVal("f-keyword")||"EU QUERO";
  var gate=$("f-requireFollow")&&$("f-requireFollow").checked;
  var msg=fieldVal("f-msg")||"Aqui está teu link 👉 https://…";
  var html='<div class="phone"><div class="phone-screen">'+
  '<div class="dm-head"><div class="dm-ava">P</div><div><b>junior.paleo</b><span>ativo agora</span></div></div>'+
  '<div class="dm-body"><div class="dm-note">comentou no teu post</div>'+
  '<div class="bubble user">'+esc(kw)+'</div>';
  html+='<div class="bubble bot">'+linkify(msg.length>420?msg.slice(0,420)+"…":msg)+'</div>';
  if(gate){
    html+='<div class="bubble bot">'+linkify(fieldVal("f-followPrompt")||"Se quiser acompanhar, segue o perfil 🦴 Também está no link da bio.")+'</div>';
  }
  var lbs=collectLinkButtons().filter(function(b){return b.title});
  if(lbs.length){
    html+='<div class="dm-link-btns">'+lbs.map(function(b){
      return '<span class="dm-link-btn">'+esc(b.title)+'</span>';
    }).join("")+'</div>';
  }
  html+='</div><div class="dm-input">Mensagem…</div></div></div>';
  wrap.innerHTML=html;
}
async function saveEditor(){
  var a=editorOriginal;
  var keyword=fieldVal("f-keyword").trim();
  var msg=fieldVal("f-msg");
  if(!keyword){toast("Falta a palavra-chave do gatilho");return}
  if(!msg.trim()){toast("Falta a mensagem de entrega");return}
  var origins=Array.prototype.map.call(document.querySelectorAll(".f-origin:checked"),function(x){return x.value});
  if(!origins.length){toast("Escolhe pelo menos uma origem");return}
  var linkButtons=collectLinkButtons();
  if(linkButtons.length>3){toast("Máximo de 3 botões de link");return}
  for(var bi=0;bi<linkButtons.length;bi++){
    if(!linkButtons[bi].title){toast("Botão "+(bi+1)+": falta o texto do botão");return}
    if(!linkButtons[bi].url){toast("Botão "+(bi+1)+": falta o link");return}
    if(linkButtons[bi].url.indexOf("https://")!==0){toast("Botão "+(bi+1)+": o link precisa começar com https://");return}
  }
  var id=(a&&a.id)||keyword.toLowerCase().normalize("NFD").replace(/[\\u0300-\\u036f]/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"");
  var originalMsg=a?(a.messages.comment||a.messages.dm||a.messages.story_reply||""):"";
  var payload={id:id,name:fieldVal("f-name").trim()||keyword,keyword:keyword,match:fieldVal("f-match"),
    origins:origins,enabled:$("f-enabled").checked,oncePerPerson:$("f-once").checked,requireFollow:$("f-requireFollow").checked,followGateOptOut:!$("f-requireFollow").checked,
    messages:(a&&a.messages&&msg===originalMsg)?a.messages:{comment:msg,dm:msg,story_reply:msg,story_mention:msg},
    delivery:{buttons:linkButtons},
    gate:{openingMessage:fieldVal("f-opening"),buttonTitle:fieldVal("f-btn"),followPrompt:fieldVal("f-followPrompt"),
      alreadyFollowedButton:fieldVal("f-btnYes"),willFollowButton:fieldVal("f-btnLater"),willFollowMessage:fieldVal("f-willFollow")},
    scope:{mode:fieldVal("f-scope"),mediaIds:Array.prototype.map.call(document.querySelectorAll(".f-media:checked"),function(x){return x.value})}};
  var btn=$("saveAuto");btn.disabled=true;btn.textContent="Salvando…";
  try{
    if(a&&a.id)await api("/api/admin/automations/"+encodeURIComponent(a.id),jsonOpts("PUT",payload));
    else await api("/api/admin/automations",jsonOpts("POST",payload));
    toast("Fluxo salvo 🦴 já está valendo");
    await load();showView("autos");
  }catch(e){toast(e.message);btn.disabled=false;btn.innerHTML=icon("check","sm")+(a&&a.id?"Salvar fluxo":"Criar automação")}
}

/* ---------- atendidos ---------- */
var STATUS={sent:["Enviado","sent"],exception:["Exceção","exception"],gate_opened:["No gate","gate"],gate_prompt:["Pediu seguir","gate"],gate_will_follow:["Vai seguir","gate"],rate_limited:["Limite/hora","gate"],dry_run:["Teste seco","other"],no_match:["Sem match","other"]};
function attRow(r){
  var st=STATUS[r.status]||[r.status||"—","other"];
  var who=r.name?(r.name+(r.username?" (@"+r.username+")":"")):(r.username?("@"+r.username):("Sem @ registrado · …"+String(r.personId||r.person_id||"").slice(-6)));
  var when=(r.createdAt||r.created_at||"").slice(0,16).replace("T"," às ");
  var origin=(ORIGINS[r.origin]||{}).label||r.origin||"";
  var attr=(r.keyword?" · palavra "+r.keyword:"")+((r.mediaId||r.media_id)?" · mídia "+String(r.mediaId||r.media_id).slice(-8):"");
  return '<div class="att-row"><div class="att-ava">'+esc(String(who).replace("@","").charAt(0).toUpperCase()||"?")+'</div>'+
  '<div class="grow"><div class="t">'+esc(who)+'</div><div class="s">'+esc(origin)+(when?" · "+esc(when):"")+esc(attr)+(r.detail?" · "+esc(r.detail):"")+'</div></div>'+
  '<span class="pill '+st[1]+'">'+st[0]+'</span></div>';
}
function renderAttended(){
  $("attendedList").innerHTML=state.attended.length?state.attended.map(attRow).join("")
    :emptyHtml("users","Ninguém atendido ainda","Quando alguém comentar a palavra-chave, aparece aqui com horário e status.");
  $("exceptionsList").innerHTML=state.exceptions.length?state.exceptions.map(attRow).join("")
    :emptyHtml("check","Nenhuma exceção","Link quebrado, parceria, reclamação e pagamento sobem pra cá sem resposta automática.");
}


/* ---------- leads e métricas (fase 2, lazy) ---------- */
function fmtNum(n){return n==null?"—":Number(n).toLocaleString("pt-BR")}
function fmtBRL(n){return n==null?"—":"R$ "+Number(n).toLocaleString("pt-BR",{minimumFractionDigits:2,maximumFractionDigits:2})}
function fmtPct(r){return r==null?"—":Math.round(r*100)+"%"}
function barRow(label,value,max,sub){
  var pct=max>0?Math.max(2,Math.round(value/max*100)):0;
  return '<div class="bar-row"><div class="bar-head"><span>'+esc(label)+'</span><b>'+fmtNum(value)+(sub?' <small>'+esc(sub)+'</small>':"")+'</b></div>'+
  '<div class="bar-track"><div class="bar-fill" style="width:'+pct+'%"></div></div></div>';
}
async function loadMetrics(){
  var wrap=$("metricsWrap");if(!wrap)return;
  wrap.innerHTML='<div class="skeleton"></div>';
  try{
    var data=await api("/api/admin/metrics?days=30");
    var leadsData=await api("/api/admin/leads?limit=100");
    var dmData=await api("/api/admin/dm-leads?limit=500&days="+state.dmDays).catch(function(){return {leads:[],summary:null}});
    state.metrics=data;state.leads=leadsData.leads||[];state.dmLeads=dmData.leads||[];state.dmSummary=dmData.summary||null;state.metricsLoaded=true;
    renderMetrics();
  }catch(e){
    wrap.innerHTML=emptyHtml("alert","Métricas indisponíveis agora",e.message);
  }
}
function renderMetrics(){
  var m=state.metrics;if(!m)return;
  var t=m.totals;
  var cards=[
    ["key","",t.triggers,"gatilhos (30 dias)"],
    ["send","ok",t.sent,"entregas"],
    ["users","gold",t.uniquePersons,"pessoas únicas"],
    ["gift","",t.leads,"leads com contato"],
    ["ext","",t.linkClicks||0,"cliques no cartão (link)"],
    ["check","gold",t.buttonClicks||0,"toques em botão"],
    ["comment","",t.noMatch,"sem palavra-chave"],
    ["alert","bad",t.exceptions,"exceções"]
  ];
  var html='<div class="stats">'+cards.map(function(c){
    return '<div class="stat '+c[1]+'"><div class="ic-wrap">'+icon(c[0])+'</div><b>'+fmtNum(c[2])+'</b><span>'+c[3]+'</span></div>';
  }).join("")+'</div>';

  html+='<div class="panel" style="margin-bottom:16px"><h3>'+icon("zap")+'Por automação / palavra-chave</h3>';
  if(m.byAutomation.length){
    var maxT=Math.max.apply(null,m.byAutomation.map(function(a){return a.triggers||a.sent}));
    html+=m.byAutomation.map(function(a){
      var sub=a.keyword?("“"+a.keyword+"” · "):"";
      sub+=fmtNum(a.sent)+" entregas · "+fmtNum(a.uniquePersons)+" pessoas · "+fmtNum(a.leads)+" leads";
      if(a.alreadyAttended)sub+=" · "+fmtNum(a.alreadyAttended)+" já atendidos";
      var next="";
      if(a.nextStep){
        next='<div class="metric-note">Próximo passo ('+esc(a.nextStep.to.join(" / "))+', '+a.nextStep.windowDays+'d): <b>'+
          fmtNum(a.nextStep.converted)+"/"+fmtNum(a.nextStep.base)+"</b> ("+fmtPct(a.nextStep.rate)+")"+
          (a.nextStep.unattributed?' · <span class="tag-est">'+fmtNum(a.nextStep.unattributed)+' não atribuído(s)</span>':"")+'</div>';
      }
      return barRow(a.name,a.triggers||a.sent,maxT,sub)+next;
    }).join("");
  }else html+='<p class="metric-note">Nenhum gatilho registrado ainda — os contadores começam no próximo evento.</p>';
  html+='<p class="metric-note">'+esc(m.notes.triggers)+'.</p></div>';

  html+='<div class="home-grid" style="margin-bottom:16px">';
  html+='<div class="panel"><h3>'+icon("comment")+'Por origem</h3>';
  html+=m.byOrigin.length?m.byOrigin.map(function(o){
    return barRow((ORIGINS[o.origin]||{}).label||o.origin,o.triggers||o.sent,Math.max.apply(null,m.byOrigin.map(function(x){return x.triggers||x.sent})),fmtNum(o.sent)+" entregas");
  }).join(""):'<p class="metric-note">Sem dados ainda.</p>';
  html+='</div>';
  html+='<div class="panel"><h3>'+icon("grid")+'Por mídia (post/story)</h3>';
  html+=m.byMedia.length?m.byMedia.slice(0,10).map(function(md){
    return barRow((md.keyword?md.keyword+" · ":"")+"mídia "+String(md.mediaId).slice(-8),md.triggers,Math.max.apply(null,m.byMedia.map(function(x){return x.triggers})),
      fmtNum(md.sent)+" entregas · "+fmtNum(md.uniquePersons)+" pessoas · "+fmtNum(md.leads)+" leads");
  }).join(""):'<p class="metric-note">Sem mídia atribuída ainda (comentários/story trazem mediaId).</p>';
  html+='<p class="metric-note">'+esc(m.notes.media)+'.</p></div></div>';

  html+='<div class="panel" style="margin-bottom:16px"><h3>'+icon("send")+'Funis — conversão próximo passo</h3>';
  html+=m.funnels.map(function(f){
    return '<div class="mini-row"><div class="grow"><div class="t">'+esc(f.from)+' → '+esc(f.to.join(" / "))+'</div>'+
    '<div class="s">'+esc(f.nextStep)+' · janela '+f.windowDays+'d</div></div>'+
    '<b>'+fmtNum(f.converted)+"/"+fmtNum(f.base)+' <span style="color:var(--gold)">'+fmtPct(f.rate)+'</span></b>'+
    (f.unattributed?'<span class="tag-est">'+fmtNum(f.unattributed)+' não atrib.</span>':"")+'</div>';
  }).join("");
  html+='<p class="metric-note">'+esc(m.notes.conversion)+'.</p></div>';

  $("metricsWrap").innerHTML=html;
  renderLeads();
  renderAds();
}
var DM_LABELS={emagrecer:"Emagrecer","ganhar-massa":"Ganhar massa","jejum-energia":"Jejum e energia","organizar-alimentacao":"Organizar alimentação","comecando-do-zero":"Começando do zero","ja-faco-paleo":"Já faz paleo","ja-faco-jejum":"Já faz jejum",performance:"Performance"};
var DM_STAGE_SHORT=["Entrou","Objetivo","Experiência","Entrega","Clicou","WhatsApp","Instalou"];
function fmtWhen(v){return v?String(v).slice(0,16).replace("T"," às "):""}
function dmFiltered(){
  var q=state.dmQ.trim().toLowerCase().replace(/^@/,"");
  return state.dmLeads.filter(function(l){
    if(state.dmStatus&&l.status!==state.dmStatus&&l.stageId!==state.dmStatus)return false;
    if(state.dmFlow&&l.automationId!==state.dmFlow)return false;
    if(q){
      var hay=[l.username,l.name,l.personId,l.keyword,l.whatsapp,l.objetivo,l.experiencia].filter(Boolean).join(" ").toLowerCase();
      if(hay.indexOf(q)<0)return false;
    }
    return true;
  });
}
function renderDmSummary(){
  var sm=state.dmSummary;if(!sm)return "";
  var cards=[
    ["users","",sm.total,"leads da DM no período"],
    ["send","ok",sm.delivered,"receberam entrega"],
    ["ext","",sm.clicked,"clicaram no cartão"],
    ["eye","gold",fmtPct(sm.clickRate),"taxa de clique (clicou/entregue)"],
    ["comment","",sm.whatsapp,"deixaram WhatsApp"],
    ["check","ok",sm.installed,"instalaram"],
    ["key","",sm.newLeads,"primeiro fluxo"],
    ["zap","gold",sm.recurring,"já usaram outro fluxo"]
  ];
  var html='<div class="stats">'+cards.map(function(c){
    return '<div class="stat '+c[1]+'"><div class="ic-wrap">'+icon(c[0])+'</div><b>'+(typeof c[2]==="number"?fmtNum(c[2]):esc(c[2]))+'</b><span>'+c[3]+'</span></div>';
  }).join("")+'</div>';
  html+='<div class="panel" style="margin-bottom:16px"><h3>'+icon("zap")+'Funil da DM — etapa a etapa</h3>';
  var maxF=Math.max(1,sm.funnel[0]?sm.funnel[0].count:0);
  html+=sm.funnel.map(function(f){
    var sub=fmtPct(f.rateFromStart)+" do início"+(f.rateFromPrev!=null?" · "+fmtPct(f.rateFromPrev)+" da etapa anterior":"");
    return barRow(f.label,f.count,maxF,sub);
  }).join("");
  html+='<p class="metric-note">'+esc(sm.notes.click)+'. '+esc(sm.notes.username)+' ('+fmtNum(sm.withoutUsername)+' sem @ no período). '+esc(sm.notes.recurring)+'.</p></div>';
  function mini(title,rows){
    if(!rows.length)return "";
    return '<div class="panel"><h3>'+icon("grid")+title+'</h3>'+rows.map(function(r){
      return barRow(r.key,r.leads,Math.max.apply(null,rows.map(function(x){return x.leads})),
        fmtNum(r.delivered)+" entregas · "+fmtNum(r.clicked)+" cliques · "+fmtNum(r.whatsapp)+" WhatsApp");
    }).join("")+'</div>';
  }
  html+='<div class="home-grid" style="margin-bottom:16px">'+mini("Por palavra",sm.byKeyword)+mini("Por origem",sm.byOrigin)+'</div>';
  return html;
}
function renderDmLeads(){
  var periods=[[1,"Hoje"],[7,"7 dias"],[30,"30 dias"],[0,"Tudo"]];
  var head='<div class="view-head" style="margin:26px 0 14px"><div><h2 style="font-size:20px">Leads da DM</h2>'+
  '<p>Quem entrou, até onde chegou, se clicou no cartão e se já tinha usado outro fluxo.</p></div>'+
  '<a class="btn ghost small" href="/api/admin/dm-leads.csv?days='+state.dmDays+'" download>'+icon("ext","sm")+'Exportar CSV</a></div>';
  head+='<div class="period-row">'+periods.map(function(pr){
    return '<button class="period-btn'+(state.dmDays===pr[0]?" on":"")+'" data-action="dm-period" data-days="'+pr[0]+'">'+pr[1]+'</button>';
  }).join("")+'</div>';
  head+=renderDmSummary();
  var flows=[];state.dmLeads.forEach(function(l){if(l.automationId&&flows.indexOf(l.automationId)<0)flows.push(l.automationId)});
  head+='<div class="lead-filters">'+
    '<input type="text" id="dmSearch" placeholder="Buscar @, nome, WhatsApp, palavra…" value="'+esc(state.dmQ)+'">'+
    '<select id="dmStatusSel"><option value="">Todos os status</option>'+
    [["iniciou","Iniciou"],["respondeu","Respondeu"],["entregue","Entregue"],["instalou","Instalou"],["clicou","Clicou no cartão"]].map(function(o){
      return '<option value="'+o[0]+'"'+(state.dmStatus===o[0]?" selected":"")+'>'+o[1]+'</option>';
    }).join("")+'</select>'+
    '<select id="dmFlowSel"><option value="">Todos os fluxos</option>'+flows.map(function(f){
      return '<option value="'+esc(f)+'"'+(state.dmFlow===f?" selected":"")+'>'+esc(f)+'</option>';
    }).join("")+'</select></div>';
  var list=dmFiltered();
  if(!state.dmLeads.length)return head+emptyHtml("users","Nenhum lead da DM no período","Quando alguém responder PALEO e tocar nas opções, aparece aqui com @, etapa, cliques e histórico de fluxos.");
  if(!list.length)return head+emptyHtml("search","Nada com esse filtro","Limpa a busca ou troca status/fluxo pra ver os outros leads do período.");
  return head+list.map(function(l){
    var title=l.name?esc(l.name)+(l.username?' <span style="color:var(--muted);font-weight:600">@'+esc(l.username)+'</span>':"")
      :(l.username?"@"+esc(l.username):"Sem @ registrado");
    var ava=l.profilePic?'<img class="lead-ava" src="'+esc(l.profilePic)+'" alt="" loading="lazy">'
      :'<div class="lead-ava">'+esc(String(l.name||l.username||"?").charAt(0).toUpperCase())+'</div>';
    var bits=[l.keyword?("palavra "+l.keyword):"",l.automationId||"",((ORIGINS[l.origin]||{}).label||l.origin||""),
      DM_LABELS[l.objetivo]||l.objetivo||"",DM_LABELS[l.experiencia]||l.experiencia||""].filter(Boolean).join(" · ");
    var badges='<span class="badge '+(l.isRecurring?"rec":"new")+'">'+(l.isRecurring?("recorrente · "+l.flowCount+" fluxos"):"primeiro fluxo")+'</span>';
    if(!l.hasUsername)badges+='<span class="badge noat">sem @ · ID '+esc(l.maskedId)+'</span>';
    if(l.clickedCard)badges+='<span class="badge click">clicou no cartão ×'+l.linkClickCount+'</span>';
    else badges+='<span class="badge">sem clique de link registrado</span>';
    if(l.buttonClickCount)badges+='<span class="badge">toques em botão ×'+l.buttonClickCount+'</span>';
    if(l.whatsapp)badges+='<span class="badge new">WhatsApp informado</span>';
    var flags=l.stageFlags||{};
    var flagIds=["entrou","objetivo","experiencia","entregue","clicou","whatsapp","instalou"];
    var track='<div class="stage-track">'+flagIds.map(function(id){
      return '<div class="stage-seg'+(flags[id]?" on":"")+'"></div>';
    }).join("")+'</div><div class="stage-labels">'+DM_STAGE_SHORT.map(function(lb,i){
      return '<span class="'+(flags[flagIds[i]]?"on":"")+'">'+lb+'</span>';
    }).join("")+'</div>';
    var flowsHtml=(l.flowsUsed||[]).length?'<div class="lead-sub" style="margin-top:10px"><b style="color:var(--ink)">Fluxos usados:</b> '+
      l.flowsUsed.map(function(f){return esc(f.keyword||f.automationId||"fluxo")+(f.firstAt?" ("+esc(fmtWhen(f.firstAt).slice(0,10))+")":"")}).join(" · ")+'</div>':"";
    var clicksHtml=(l.clicks||[]).length?'<div class="lead-sub"><b style="color:var(--ink)">Cliques:</b> '+
      l.clicks.map(function(c){return (c.type==="link"?"cartão":"botão")+" “"+esc(c.label)+"” "+esc(fmtWhen(c.at))}).join(" · ")+'</div>':"";
    var timeline=(l.timeline||[]).length?'<ul class="timeline">'+l.timeline.map(function(e){
      return '<li><span><b>'+esc(e.label)+'</b></span><span class="when">'+esc(fmtWhen(e.at))+'</span></li>';
    }).join("")+'</ul>':"";
    var wa=l.whatsapp?' · <a href="https://wa.me/'+esc(l.whatsapp)+'" target="_blank" rel="noopener">+'+esc(l.whatsapp)+'</a>':"";
    return '<div class="lead-card"><div class="lead-top">'+ava+
    '<div class="grow" style="flex:1;min-width:0"><div class="lead-name">'+title+'</div>'+
    '<div class="lead-sub">'+esc(bits)+wa+'</div>'+
    '<div class="lead-sub">Etapa: <b style="color:var(--ink)">'+esc(l.stageLabel||l.status||"iniciou")+'</b>'+
    (l.startedAt?" · entrou "+esc(fmtWhen(l.startedAt)):"")+(l.updatedAt?" · última ação "+esc(fmtWhen(l.updatedAt)):"")+'</div>'+
    '<div class="badges">'+badges+'</div></div>'+
    '<span class="pill '+esc(l.status||"iniciou")+'">'+esc(l.status||"iniciou")+'</span></div>'+
    track+flowsHtml+clicksHtml+timeline+'</div>';
  }).join("");
}
function renderLeads(){
  var wrap=$("leadsWrap");if(!wrap)return;
  var head='<div class="view-head" style="margin:26px 0 14px"><div><h2 style="font-size:20px">Leads com contato</h2>'+
  '<p>Formulário opcional da página, com consentimento. Exporta e chama no WhatsApp.</p></div>'+
  '<a class="btn ghost small" href="/api/admin/leads.csv" download>'+icon("ext","sm")+'Exportar CSV</a></div>';
  if(!state.leads.length){
    wrap.innerHTML=renderDmLeads()+head+emptyHtml("users","Nenhum lead ainda","Quando alguém deixar nome e WhatsApp no formulário da página, aparece aqui.");
    return;
  }
  wrap.innerHTML=renderDmLeads()+head+state.leads.map(function(l){
    var when=(l.createdAt||"").slice(0,16).replace("T"," às ");
    var utm=[l.utm_source,l.utm_medium,l.utm_campaign].filter(Boolean).join(" / ");
    return '<div class="att-row"><div class="att-ava">'+esc(String(l.name||"?").charAt(0).toUpperCase())+'</div>'+
    '<div class="grow"><div class="t">'+esc(l.name)+'</div><div class="s">'+
    '<a href="https://wa.me/'+esc(l.whatsapp)+'" target="_blank" rel="noopener">+'+esc(l.whatsapp)+'</a>'+
    (l.email?" · "+esc(l.email):"")+" · "+esc(l.interest||"")+(when?" · "+esc(when):"")+
    (utm?" · "+esc(utm):"")+(l.keyword?" · palavra "+esc(l.keyword):"")+'</div></div>'+
    '<span class="pill gate">'+esc(l.status||"novo")+'</span></div>';
  }).join("");
}
function renderAds(){
  var wrap=$("adsWrap");if(!wrap||!state.metrics)return;
  var ads=state.metrics.ads;
  var html='<div class="view-head" style="margin:26px 0 14px"><div><h2 style="font-size:20px">Anúncios × automações</h2>'+
  '<p>Snapshot importado do Meta Ads — não é tempo real. Custo exato só com mediaId; o resto é estimado e rotulado.</p></div></div>';
  if(!ads.hasSnapshot){
    html+='<div class="empty"><div class="ic-wrap">'+icon("alert")+'</div><h3>Sem snapshot importado</h3>'+
    '<p>Nenhum dado de anúncio ainda. Importa um snapshot abaixo ou pela ponte do Muse (docs/ADS-BRIDGE.md). '+
    (ads.ingestTokenConfigured?"Token de ingestão configurado.":"Token de ingestão (ADS_INGEST_TOKEN) ainda não cadastrado na Vercel — por enquanto, import só logado aqui.")+'</p></div>';
  }else{
    html+='<p class="metric-note">Último lote: '+esc((ads.latest.importedAt||"").slice(0,16).replace("T"," às "))+
      " · "+ads.latest.count+" anúncio(s) · gasto "+fmtBRL(ads.totals.spend)+
      " · "+fmtNum(ads.totals.impressions)+" impressões · "+fmtNum(ads.totals.clicks)+" cliques · "+
      ads.totals.mapped+"/"+ads.rows.length+" mapeados</p>";
    html+='<div class="mtable-wrap"><table class="mtable"><thead><tr><th>Anúncio</th><th>Gasto</th><th>Automação</th><th>Gatilhos</th><th>Leads</th><th>Conversões</th><th>Custo/gatilho</th><th>Custo/lead</th><th>Base</th></tr></thead><tbody>';
    html+=ads.rows.map(function(r){
      var basis=r.basis==="exato-media"?'<span class="tag-exact">exato (mídia)</span>'
        :r.basis==="estimado-automacao"?'<span class="tag-est">estimado</span>'
        :'<span class="tag-est">sem mapeamento</span>';
      return "<tr><td>"+esc(r.adName||r.campaignName||r.adId||r.campaignId||"—")+
      (r.mediaId?'<div class="s">mídia '+esc(String(r.mediaId).slice(-8))+"</div>":"")+"</td>"+
      "<td>"+fmtBRL(r.spend)+"</td><td>"+esc(r.automationId||"—")+(r.keyword?" ("+esc(r.keyword)+")":"")+"</td>"+
      "<td>"+fmtNum(r.triggers)+"</td><td>"+fmtNum(r.leads)+"</td><td>"+fmtNum(r.conversions)+"</td>"+
      "<td>"+fmtBRL(r.costPerTrigger)+"</td><td>"+fmtBRL(r.costPerLead)+"</td><td>"+basis+"</td></tr>";
    }).join("");
    html+="</tbody></table></div>";
    html+='<p class="metric-note">'+esc(ads.note)+'.</p>';
  }
  html+='<div class="panel" style="margin-top:16px"><h3>'+icon("edit")+'Mapeamento anúncio → automação</h3>'+
  '<p class="metric-note">JSON: chave = adId, campaignId ou mediaId; valor = {"automationId":"prompt-mini-eu","matchType":"estimated"}. '+
  'matchType "exact" só quando tiveres certeza da ligação anúncio↔mídia.</p>'+
  '<textarea id="adsMapText" style="min-height:90px;font-family:monospace;font-size:13px">'+esc(JSON.stringify(ads.map||{},null,2))+'</textarea>'+
  '<p style="margin:12px 0 0"><button class="btn small" data-action="save-ads-map">'+icon("check","sm")+'Salvar mapeamento</button></p></div>';
  html+='<div class="panel" style="margin-top:16px"><h3>'+icon("plus")+'Importar snapshot manual</h3>'+
  '<p class="metric-note">Cola um snapshot ou {"snapshots":[...]} com adId/campaignId, spend, impressions, clicks, periodStart, periodEnd e mediaId/automationId se souber.</p>'+
  '<textarea id="adsImportText" style="min-height:90px;font-family:monospace;font-size:13px" placeholder="{&quot;snapshots&quot;:[{&quot;adId&quot;:&quot;123&quot;,&quot;spend&quot;:50,&quot;impressions&quot;:1000,&quot;clicks&quot;:40,&quot;periodStart&quot;:&quot;2026-12-15&quot;,&quot;periodEnd&quot;:&quot;2026-12-22&quot;,&quot;automationId&quot;:&quot;prompt-mini-eu&quot;}]}"></textarea>'+
  '<p style="margin:12px 0 0"><button class="btn small ghost" data-action="import-ads">'+icon("send","sm")+'Importar snapshot</button></p></div>';
  wrap.innerHTML=html;
}
document.addEventListener("input",function(e){
  if(e.target.id==="dmSearch"){state.dmQ=e.target.value;renderLeads();var inp=$("dmSearch");if(inp){inp.focus();inp.setSelectionRange(inp.value.length,inp.value.length)}}
});
document.addEventListener("change",function(e){
  if(e.target.id==="dmStatusSel"){state.dmStatus=e.target.value;renderLeads()}
  if(e.target.id==="dmFlowSel"){state.dmFlow=e.target.value;renderLeads()}
});
document.addEventListener("click",async function(e){
  var btn=e.target.closest("[data-action]");if(!btn)return;
  if(btn.dataset.action==="refresh-metrics"){loadMetrics();return}
  if(btn.dataset.action==="dm-period"){state.dmDays=Number(btn.dataset.days);loadMetrics();return}
  if(btn.dataset.action==="save-ads-map"){
    try{
      var map=JSON.parse($("adsMapText").value||"{}");
      await api("/api/admin/ads/map",jsonOpts("PUT",{map:map}));
      toast("Mapeamento salvo 🦴");loadMetrics();
    }catch(err){toast("Mapa inválido: "+err.message)}
    return;
  }
  if(btn.dataset.action==="import-ads"){
    try{
      var data=JSON.parse($("adsImportText").value||"{}");
      var r=await api("/api/admin/ads/import",jsonOpts("POST",data));
      toast("Snapshot importado: "+r.count+" anúncio(s) 🦴");loadMetrics();
    }catch(err){toast("Import falhou: "+err.message)}
  }
});

/* ---------- carga ---------- */
function renderAll(){renderHome();renderTemplates();renderAutos();renderPosts();renderAttended();paintNav()}
async function load(){
  try{
    var s=await api("/api/admin/state");
    state.automations=s.automations;state.mediaOverrides=s.mediaOverrides||{};state.stats=s.stats||{sent:0,exceptions:0};
    try{state.templates=await api("/api/admin/templates")}catch(e){state.templates=[]}
    showApp();renderAll();
    var m=await api("/api/admin/media");
    state.media=m.media||[];state.stories=m.stories||[];
    if(m.storiesError)toast("Stories indisponíveis na API agora");
    renderHome();renderPosts();
    state.attended=await api("/api/admin/attended");
    state.exceptions=await api("/api/admin/exceptions");
    renderAttended();state.loaded=true;
  }catch(e){if(e.message!=="sessão expirada")toast(e.message)}
}
paintNav();
load();
</script></body></html>`;
