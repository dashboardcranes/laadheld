// Fixed official destinations; never accept arbitrary URLs or forward a query string.
export const outboundDestinations = Object.freeze({
  'essent': 'https://www.essent.nl/elektrisch-laden/laadpas',
  'vattenfall-incharge': 'https://incharge.vattenfall.nl/laadpas',
  'fastned': 'https://www.fastnedcharging.com/nl/laden/tarieven',
  'anwb': 'https://www.anwb.nl/auto/elektrisch-rijden/laadpas-abonnement',
  'e-flux': 'https://www.e-flux.io/nl/producten/laadpassen',
  'eneco': 'https://www.eneco-emobility.com/nl-nl/laadtarieven',
  'shell-recharge': 'https://www.shell.nl/elektrisch-opladen/Tarieven.html',
  'tap-electric': 'https://tapelectric.app/nl/laadpas/',
  'greenchoice': 'https://www.greenchoice.nl/mobiliteit/laadpas/',
  'laadkompas': 'https://laadkompas.nl/laadpas/',
  'electroverse': 'https://electroverse.com/community/electroverse-features/a-beginner-s-guide-to-octopus-electroverse',
  'plugsurfing': 'https://plugsurfing.com/blog/charging-card/',
  'justplugin': 'https://justplugin.nl/laadpassen/justplugin-laadpas/'
});
export function outboundResponse(request) {
  const path = new URL(request.url).pathname;
  const slug = path.startsWith('/go/') ? path.slice(4) : '';
  if (!Object.hasOwn(outboundDestinations, slug)) return null;
  if (!['GET','HEAD'].includes(request.method)) return {response:new Response('Methode niet toegestaan',{status:405,headers:{'X-Robots-Tag':'noindex'}}),slug:null};
  return {slug,response:new Response(null,{status:302,headers:{Location:outboundDestinations[slug],'Cache-Control':'private, no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex'}})};
}
