'use strict';
// Direct provider links: no paid links until the advertiser explicitly accepts Laadheld.
const directProviders = new Set(['essent','vattenfall-incharge','fastned','anwb','e-flux','eneco','shell-recharge','tap-electric','greenchoice','laadkompas','electroverse','plugsurfing','justplugin']);
function providerLink(slug) {
  if (!directProviders.has(slug)) return '';
  return '<div class="provider-actions"><a href="/go/'+encodeURIComponent(slug)+'" rel="noopener noreferrer" referrerpolicy="no-referrer">Bekijk aanbod bij de aanbieder ↗</a><span class="small">Officiële aanbieder; controleer de voorwaarden daar.</span></div>';
}
if(typeof module!=='undefined')module.exports={providerLink,directProviders};
