// Atlas tools: the only way answers get their facts.
// Each tool has a fixed name, fixed inputs and a structured result with sources. The same tool always reads the same records
// the same way, so an answer can be checked. Today Ask picks tools with simple rules; later Navigator (AI) only decides which
// tool to call with what inputs, and phrases the reply from what the tool returned. It never invents a fact.
// Exposed as window.AtlasTools: list(), schemas(), call(name, args), plus resolveProperties(text) for conversation references.
const AtlasTools=(()=>{
 const F=Ask.F,BIT=Ask.BIT,num=v=>v==null?null:+v;
 const asOf=()=>({properties:'2026-12-22',tax_list:typeof Ask.taxAsOf==='function'?Ask.taxAsOf():Ask.taxAsOf||null,sales:typeof Ask.salesAsOf==='function'?Ask.salesAsOf():Ask.salesAsOf||null,capital:AtlasApp.capAsOf()||null});
 const SRC={tax:'NJ MOD-IV 2026 tax list (Mercer County)',sales:'NJ SR1A deed sales',zoning:'City of Trenton 2023 zoning map',layers:'NJ and federal public layers (redevelopment, Opportunity Zones, contaminated sites, permits)',hist:'NJ Historic Preservation Office',listings:'Broker listing pages, collected weekly',capital:'Trenton Forward Atlas capital catalog',atlas:'Trenton Forward Atlas records'};
 const need=(r,id)=>{if(!r)throw new Error('No property with id '+id);return r};
 const ownerOf=r=>Ask.has(r,BIT.city)?'City of Trenton':/^Public|school/i.test(Ask.typeOf(r))?'Other public owner':Ask.exempt(r)?'Tax-exempt owner (church, school or nonprofit)':'Private owner';
 const sizeOf=r=>r[F.sqft]?{value:r[F.sqft],kind:'documented',source:SRC.tax}:r[F.lo]?{value:Math.round((r[F.lo]+r[F.hi])/2),low:r[F.lo],high:r[F.hi],kind:'estimated',source:'Atlas estimate from building footprint and stories'}:{value:null,kind:'unknown'};
 function brief(r){const s=sizeOf(r);return {id:r[F.id],address:r[F.addr],use:Ask.typeOf(r),building_size_sqft:s.value,size_kind:s.kind,assessed_value:num(r[F.av]),year_built:num(r[F.year])||null,
  city_owned:Ask.has(r,BIT.city),for_sale:Ask.has(r,BIT.listed),for_lease:Ask.isLease(r),urban_enterprise_zone:Ask.has(r,BIT.uez)}}
 function property(r){
  const L=Ask.layer(r[F.id]),sale=Ask.sale(r[F.id]),z=(L.z?String(L.z).split(':')[0].trim().toUpperCase():''),lst=(Ask.listingsFor(r[F.id])||[]).filter(x=>x.active);
  return {id:r[F.id],address:r[F.addr],block:r[F.block]||null,lot:r[F.lot]||null,zip:r[F.zip]||null,location:r[F.lat]?{lat:r[F.lat],lng:r[F.lng]}:null,
   use:Ask.typeOf(r),building:r[F.bldg]||null,stories:num(r[F.stories])||null,building_size_sqft:sizeOf(r),year_built:num(r[F.year])||null,
   assessed:{total:num(r[F.av]),land:num(r[F.land]),improvements:num(r[F.impr]),note:'Assessed value is not market value.',source:SRC.tax},
   estimated_annual_tax:Ask.exempt(r)?null:Ask.tax(r)||null,tax_exempt:!!Ask.exempt(r),
   ownership:ownerOf(r),owner_names_shown:false,
   market:{listings:lst.map(x=>({status:x.status,price:x.price||null,price_text:x.priceText||null,broker:x.src,url:x.url})),asking_price:num(r[F.ask])||null,
    last_sale:sale?{date:sale.date,price:sale.price,market_sale:sale.price>100}:null,sales_source:SRC.sales},
   planning:{zoning:z?{code:z,name:AtlasApp.zoneName(z)}:null,redevelopment_area:L.rd?L.rd[0]:null,opportunity_zone:!!(L.oz||L.oz2),opportunity_zone_2018_list:!!L.oz,opportunity_zone_2027_list:!!L.oz2,
    urban_enterprise_zone:Ask.has(r,BIT.uez),historic:!!(Ask.has(r,BIT.hist)||Ask.isRegister(r)||Ask.isLocal(r)),flood_zone:Ask.has(r,BIT.flood),
    contaminated_site_on_property:(L.ks||[]).length>0,contaminated_sites_nearby:L.kn||0,permits_since_2020:L.pc||0,latest_permit:L.pm&&L.pm[0]?L.pm[0][0]:null,
    layers_loaded:!!Ask.layers()},
   same_address_records:(()=>{const g=Ask.sameAddress(Ask.rows().filter(x=>x[F.addr].toLowerCase()===r[F.addr].toLowerCase()));if(!g)return null;
    return {records:g.count,block:g.block,subdivided_lot:g.subdivided,with_building:g.built.length,without_building:g.empty.length,total_assessed:g.totalAssessed,
     building_size_total_sqft:g.buildingSize,documented_size_units:g.documentedUnits,
     breakdown:g.records.map(x=>({id:x[F.id],lot:x[F.lot],building:x[F.bldg]||null,year_built:num(x[F.year])||null,size_sqft:x[F.sqft]||null,assessed:num(x[F.av]),use:Ask.typeOf(x)})),
     note:'Separate tax records at one address. Do not describe them as one property; state how many records and what each is.'}})(),
   size_note:(()=>{const n=Ask.sizeNote&&Ask.sizeNote(r[F.id]);return n&&n.state==='not-building'?'No building is described. The records show an area of '+n.area+' sq ft, most likely land, so it is not used as floor area.':null})(),
   sources:[SRC.tax,SRC.sales,SRC.zoning,SRC.layers,SRC.hist,SRC.listings]}
 }
 // differences between properties, stated only from values on record
 const AV=p=>p.same_address_records?p.same_address_records.total_assessed:p.assessed.total;
 const SZ=p=>p.same_address_records?(p.same_address_records.building_size_total_sqft||null):p.building_size_sqft.value;
 function compare(P){const out={},pts=[];
  P.filter(p=>p.same_address_records).forEach(p=>{const g=p.same_address_records;
   pts.push(p.address+' is '+g.records+' separate tax records'+(g.subdivided_lot?' on one subdivided lot':'')+': '+g.with_building+' with a building'+(g.without_building?', '+g.without_building+' without':'')+', assessed '+Ask.money(g.total_assessed)+' together. Each record can be opened on its own.')});
  const by=(label,get,unit,fmt)=>{const v=P.map(get);const ok=v.map((x,i)=>[x,i]).filter(([x])=>x!=null&&x>0);if(ok.length<2)return;
   ok.sort((a,b)=>b[0]-a[0]);const [hi,hiI]=ok[0],[lo,loI]=ok[ok.length-1];out[label]={values:v,highest:P[hiI].address,lowest:P[loI].address,ratio:lo?+(hi/lo).toFixed(2):null,difference:hi-lo,unit};
   return {hi,hiI,lo,loI,fmt}};
  const sz=by('building_size',SZ,'sq ft');
  if(sz){const est=P.some(p=>p.building_size_sqft.kind!=='documented'),r=sz.hi/sz.lo;
   pts.push(P[sz.hiI].address+' is the larger building: about '+Math.round(sz.hi).toLocaleString('en-US')+' sq ft'+(P[sz.hiI].building_size_sqft.kind==='estimated'?' (estimated)':'')+' against '+Math.round(sz.lo).toLocaleString('en-US')+' sq ft'+(P[sz.loI].building_size_sqft.kind==='estimated'?' (estimated)':'')+' at '+P[sz.loI].address+(r>=1.15?', roughly '+(r>=1.95?r.toFixed(1)+' times':Math.round((r-1)*100)+'%')+' '+(r>=1.95?'the size':'larger'):', about the same size')+'.'+(est?' At least one size is an Atlas estimate, so treat the difference as approximate.':''))}
  else{const why=P.filter(p=>!SZ(p)).map(p=>{const g=p.same_address_records;return g?p.address+' (size documented for '+g.documented_size_units+' of '+g.with_building+' units'+(g.documented_size_units?', '+g.breakdown.filter(x=>x.size_sqft).map(x=>'lot '+x.lot+' '+x.size_sqft.toLocaleString('en-US')+' sq ft').join(', '):'')+')':p.address+' (no size on record)'});
   const known=P.filter(p=>SZ(p)).map(p=>p.address+' is about '+Math.round(SZ(p)).toLocaleString('en-US')+' sq ft'+(p.building_size_sqft.kind==='estimated'&&!p.same_address_records?' (estimated)':''));
   pts.unshift('Sizes can’t be compared one to one: '+why.join('; ')+'.'+(known.length?' '+known.join('; ')+'.':''))}
  const av=by('assessed_value',AV,'$');if(av)pts.push(P[av.hiI].address+' is assessed higher: '+Ask.money(av.hi)+' against '+Ask.money(av.lo)+'. Assessed value is not market value.');
  const per=by('assessed_per_sqft',p=>AV(p)&&SZ(p)?AV(p)/SZ(p):null,'$ per sq ft');
  if(per)pts.push('Per square foot of building: '+P.map(p=>p.address+' '+(AV(p)&&SZ(p)?Ask.money(Math.round(AV(p)/SZ(p))):'n/a')).join(', ')+'.');
  const yr=P.map(p=>p.year_built);if(yr.filter(Boolean).length>=2&&new Set(yr).size>1)pts.push('Year built: '+P.map(p=>p.address+' '+(p.year_built||'not on record')).join(', ')+'.');
  const uses=new Set(P.map(p=>p.use));if(uses.size>1)pts.push('They are classed differently: '+P.map(p=>p.address+' as '+p.use.toLowerCase()).join(', ')+'.');
  return {differences:out,summary_points:pts}}
 const F2S={uses:'uses',min_sqft:'min',max_sqft:'max',min_assessed:'avMin',max_assessed:'avMax',built_from:'yearFrom',built_to:'yearTo',owner:'own',zip:'zip',zoning:'zone',urban_enterprise_zone:'uez',opportunity_zone:'oz',redevelopment_area:'redev',historic:'hist',for_sale:'listed',for_lease:'lease',contaminated_site:'kcs',sort:'sort'};
 function toSpec(f){const s={};f=f||{};Object.entries(F2S).forEach(([k,v])=>{if(f[k]!==undefined&&f[k]!==null&&f[k]!==false&&!(Array.isArray(f[k])&&!f[k].length))s[v]=f[k]});
  if(f.flood==='in')s.flood=true;if(f.flood==='out')s.noFlood=true;if(f.sold_since)s.soldFrom=f.sold_since;if(f.permits_since)s.permitFrom=f.permits_since;
  if(f.street){const st=Ask.findStreets(f.street)[0];if(!st)throw new Error('No Trenton street matches “'+f.street+'”');s.streetKey=st.key;s.streetName=st.name}
  if(f.near){const l=Ask.landmarks().find(x=>x.name===String(f.near).toLowerCase());if(!l)throw new Error('Unknown landmark “'+f.near+'”. Use one of: '+[...new Set(Ask.landmarks().map(x=>x.name))].join(', '));s.near={lat:l.lat,lng:l.lng,r:l.r,name:l.name}}
  return s}
 const FILTERS={type:'object',description:'Property filters. Leave out anything the person did not ask for.',properties:{
  uses:{type:'array',items:{enum:['commercial','industrial','vacant','residential','public','institutional']}},min_sqft:{type:'number',description:'Building floor area, documented or estimated. Properties with no size on record are left out when set.'},max_sqft:{type:'number'},
  min_assessed:{type:'number'},max_assessed:{type:'number'},built_from:{type:'integer'},built_to:{type:'integer'},owner:{enum:['city','public','exempt','private']},
  street:{type:'string',description:'Any Trenton street, e.g. "Broad St". Typos are matched to real streets.'},near:{type:'string',description:'A landmark name, e.g. "train station", "downtown", "state house".'},zip:{type:'string'},zoning:{type:'string',description:'Zoning code, e.g. "DT", "C-MS".'},
  urban_enterprise_zone:{type:'boolean'},opportunity_zone:{type:'boolean'},redevelopment_area:{type:'boolean'},historic:{type:'boolean'},for_sale:{type:'boolean'},for_lease:{type:'boolean'},
  contaminated_site:{type:'boolean'},flood:{enum:['in','out']},sold_since:{type:'string',format:'date'},permits_since:{type:'string',format:'date'},
  sort:{enum:['size','small','low','high','old','new']}}};
 const capBrief=p=>({id:p.id,name:p.name,provider:p.provider,type:p.kind,status:p.availability||'unknown',amount:p.amountText||p.amount||null,deadline:p.deadline||null,deadline_note:p.deadlineNote||null,geography:p.geo||null,url:p.url||null});
 const capReady=async()=>{await AtlasApp.loadCapital()};
 const TOOLS=[
  {name:'resolve_address',description:'Turn an address as typed (with or without St/Ave, with typos, ranges like "159 to 161 Mercer") into Atlas property ids. Always call this before any tool that needs a property id.',
   input_schema:{type:'object',required:['text'],properties:{text:{type:'string'}}},
   run:({text})=>{const t=normRange(text);let hits=Ask.findAddress(t);let corrected=null;
    if(!hits.length){const la=Ask.looseAddress('at '+t);if(la){hits=la.hits;corrected=la.fixed||null}}
    const g=Ask.sameAddress(hits);
    return {matches:hits.slice(0,8).map(brief),total:hits.length,corrected_to:corrected,same_building:g?{records:g.count,block:g.block,lots:g.lots,with_building:g.built.length,total_assessed:g.totalAssessed,main_record:g.main[F.id],note:'Several separate tax records share this address. Say so and list them; use main_record only to refer to the address as a whole.'}:null,sources:[SRC.tax]}}},
  {name:'get_property',description:'Everything Atlas has on one property: facts, size (documented, estimated or unknown), assessment, ownership type, market activity, planning and incentive districts, with sources. Owner names are never returned.',
   input_schema:{type:'object',required:['id'],properties:{id:{type:'string'}}},
   run:({id})=>property(need(Ask.byId(id),id))},
  {name:'compare_properties',description:'Compare 2 to 4 properties side by side: size, assessed value, value per square foot, year built, use, ownership, market and planning. Returns the differences and plain summary points stated only from records.',
   input_schema:{type:'object',required:['ids'],properties:{ids:{type:'array',items:{type:'string'},minItems:2,maxItems:4}}},
   run:({ids})=>{const P=ids.map(id=>property(need(Ask.byId(id),id)));return {properties:P,...compare(P),sources:[SRC.tax,SRC.sales,SRC.layers]}}},
  {name:'search_properties',description:'Find properties that match filters. Returns the total and the first results. Counts are exact; nothing is sampled.',
   input_schema:{type:'object',properties:{filters:FILTERS,limit:{type:'integer',default:10,maximum:50}}},
   run:({filters,limit=10})=>{const sp=toSpec(filters),a=Ask.runSpec(sp);return {total:a.total,filters_applied:Ask.pillsOf(sp).map(x=>x[1]),results:a.rows.slice(0,Math.min(limit,50)).map(brief),data_quality:a.quality,sources:a.sources}}},
  {name:'count_properties',description:'How many properties match filters, without listing them.',
   input_schema:{type:'object',properties:{filters:FILTERS}},run:({filters})=>({total:Ask.countSpec(toSpec(filters)),sources:[SRC.tax]})},
  {name:'nearby_properties',description:'Properties within a distance of one property, optionally filtered.',
   input_schema:{type:'object',required:['id'],properties:{id:{type:'string'},radius_ft:{type:'number',default:1300},filters:FILTERS,limit:{type:'integer',default:10}}},
   run:({id,radius_ft=1300,filters,limit=10})=>{const r=need(Ask.byId(id),id),m=radius_ft/3.281,a=Ask.runSpec(toSpec(filters));
    const near=a.rows.filter(x=>x!==r&&x[F.lat]).map(x=>[Ask.dist(r[F.lat],r[F.lng],x[F.lat],x[F.lng]),x]).filter(([d])=>d<=m).sort((x,y)=>x[0]-y[0]);
    return {center:r[F.addr],radius_ft,total:near.length,results:near.slice(0,limit).map(([d,x])=>({...brief(x),distance_ft:Math.round(d*3.281)})),sources:[SRC.tax]}}},
  {name:'property_sales',description:'Recorded sales of one property since 2020, and recent sales of similar nearby properties for context. Atlas does not estimate a price.',
   input_schema:{type:'object',required:['id'],properties:{id:{type:'string'}}},
   run:({id})=>{const r=need(Ask.byId(id),id);const H=(Ask.history(id)||[]).slice(),ls=Ask.sale(id);if(ls&&!H.some(x=>x.date===ls.date))H.push({date:ls.date,price:ls.price,usable:ls.price>100,source:'NJ tax list (deed record)'});H.sort((a,b)=>b.date.localeCompare(a.date));
    return {address:r[F.addr],sales:H,comparable_sales:Ask.comps(r).map(c=>({...brief(c.row),sale_date:c.sale.date,sale_price:c.sale.price,distance_ft:Math.round(c.d*3.281)})),note:'Comparable sales are context, not an appraisal.',sources:[SRC.sales]}}},
  {name:'corridor_scorecard',description:'A scorecard for any Trenton street: properties, vacancy, City ownership, commercial mix, Enterprise Zone share, median assessed value, listings. Can be narrowed by filters.',
   input_schema:{type:'object',required:['street'],properties:{street:{type:'string'},filters:FILTERS}},
   run:({street,filters})=>{const st=Ask.findStreets(street)[0];if(!st)throw new Error('No Trenton street matches “'+street+'”');const sp={...toSpec(filters),streetKey:st.key,streetName:st.name,corridor:true};
    const c=AtlasApp.corridorCard(sp);return {street:st.name,total:c.total,stats:c.stats.map(([label,value,note])=>({label,value,note})),filters_applied:Ask.pillsOf(sp).filter(x=>x[0]!=='street').map(x=>x[1]),sources:c.sources}}},
  {name:'find_streets',description:'Look up Trenton streets by name, with how many properties each has. Use when a street name is unclear.',
   input_schema:{type:'object',required:['query'],properties:{query:{type:'string'}}},run:({query})=>({streets:Ask.findStreets(query).slice(0,10).map(x=>({name:x.name,properties:x.n,corrected:!!x.fixed}))})},
  {name:'find_capital',description:'Funding programs from the capital catalog that match purpose, applicant, type, status and geography. Open and local programs first.',
   input_schema:{type:'object',properties:{uses:{type:'array',items:{type:'string'},description:'Purposes, e.g. real_estate, construction, historic, environmental, housing, workforce, operations, equipment, energy, startup, planning.'},who:{type:'array',items:{type:'string'},description:'small_business, nonprofit, developer, property_owner, startup.'},
    type:{type:'array',items:{type:'string'},description:'grant, loan, loan_guarantee, tax_credit, tax_benefit, equity.'},status:{enum:['open','upcoming','check','closed','all']},trenton_only:{type:'boolean'},limit:{type:'integer',default:8}}},
   run:async({uses,who,type,status,trenton_only,limit=8})=>{await capReady();const sp={fund:true};if(uses&&uses.length)sp.uses=uses;if(who&&who.length)sp.who=who;if(type&&type.length)sp.kind=type;if(status&&status!=='all')sp.status=status;if(trenton_only)sp.trenton=true;
    const a=AtlasApp.fundRun(sp);return {total:a.total,programs:a.programs.slice(0,limit).map(capBrief),note:'Eligibility is set by each program. Being in an incentive zone is not eligibility.',sources:a.sources}}},
  {name:'capital_for_property',description:'Funding programs that may fit one property, based on its use, districts and condition, with the reasons for each match.',
   input_schema:{type:'object',required:['id'],properties:{id:{type:'string'}}},
   run:async({id})=>{await capReady();const r=need(Ask.byId(id),id),sp=AtlasApp.fundSpecFor(r),a=AtlasApp.fundRun(sp);return {address:r[F.addr],matched_on:{purposes:sp.uses},total:a.total,programs:a.programs.slice(0,8).map(capBrief),sources:a.sources}}},
{name:'capital_for_business',description:'Money and free help for a business, with or without a property: by stage, kind of business, what the money is for and owner certifications. Returns money (grants, loans, tax benefits) and free help (advising, technical assistance) separately, with next steps.',
   input_schema:{type:'object',properties:{stage:{enum:['idea','new','established','growing']},sector:{enum:['retail','food','services','manufacturing','technology','arts']},
    needs:{type:'array',items:{enum:['startup_costs','equipment','working_capital','hiring_training','space','advice']}},owner_certifications:{type:'array',items:{enum:['minority-owned','woman-owned','veteran-owned']}},
    property_id:{type:'string',description:'Optional: the space the business would use, so space-related programs and zone benefits are included.'},open_now:{type:'boolean'},limit:{type:'integer',default:6}}},
   run:async({stage,sector,needs,owner_certifications,property_id,open_now,limit=6})=>{await capReady();
    const WHO={idea:['startup','small_business'],new:['startup','small_business','business'],established:['small_business','business'],growing:['small_business','business']};
    const NEED={startup_costs:['startup','operations'],equipment:['equipment'],working_capital:['operations'],hiring_training:['workforce'],space:['real_estate','construction'],advice:['planning','operations']};
    const sp={fund:true,biz:true};sp.who=WHO[stage]||['startup','small_business','business'];if(stage)sp.stage=stage;if(sector)sp.sector=sector;
    let uses=[...new Set((needs||[]).flatMap(n=>NEED[n]||[]))];const r=property_id?need(Ask.byId(property_id),property_id):null;if(r){uses=[...new Set([...uses,'real_estate','construction'])];sp.forProp=property_id}
    if(uses.length)sp.uses=uses;if(owner_certifications&&owner_certifications.length)sp.certs=owner_certifications.flatMap(c=>c==='veteran-owned'?['veteran-owned','disabled-veteran']:[c]);if(open_now)sp.status='open';
    const a=AtlasApp.fundRun(sp),money=a.programs.filter(p=>p.kind!=='technical_assistance'),help=a.programs.filter(p=>p.kind==='technical_assistance');
    return {matched_on:{stage:stage||null,sector:sector||null,needs:needs||[],owner_certifications:owner_certifications||[],property:r?r[F.addr]:null,property_in_enterprise_zone:r?Ask.has(r,BIT.uez):null},
     total:a.total,money:money.slice(0,limit).map(capBrief),money_total:money.length,free_help:help.slice(0,4).map(capBrief),free_help_total:help.length,
     next_steps:[{step:'Get free advice',programs:help.slice(0,2).map(p=>p.id)},{step:'Register the business',url:'https://business.nj.gov'},{step:'Line up money',action:'get_program'},{step:'Find a location',action:'start_guide',goal:'business',skip_if:!!r},{step:'Talk to someone',action:'request_help'}],
     note:'Eligibility is set by each program. Programs for certified owners appear only when that certification is chosen.',sources:a.sources}}},
  {name:'get_program',description:'One funding program in full, with its next steps: who qualifies, how to apply, deadline and status.',
   input_schema:{type:'object',required:['id'],properties:{id:{type:'string'}}},
   run:async({id})=>{await capReady();const p=AtlasApp.capAll().find(x=>x.id===id);if(!p)throw new Error('No program with id '+id);const days=p.deadline?Math.ceil((new Date(p.deadline)-new Date())/864e5):null;
    return {...capBrief(p),description:p.summary||p.description||null,applicants:p.applicants||null,uses:p.uses||[],who:p.who||[],
     next_steps:[{step:'Check you qualify',detail:p.applicants||'Eligibility is set by the program.'},{step:'Start the application',url:p.url||null,status:p.availability||'unknown',days_left:days},{step:'Talk to someone',action:'request_help'},{step:'Track it',action:'save_to_project',due:p.deadline||null}],
     checked:p.reviewed||p.checked||null,sources:[SRC.capital,p.url].filter(Boolean)}}},
  {name:'get_fact',description:'City-wide facts Atlas keeps: the property tax rate, data dates and coverage.',
   input_schema:{type:'object',required:['topic'],properties:{topic:{enum:['tax_rate','data_dates','coverage']}}},
   run:({topic})=>topic==='tax_rate'?{rate_per_100:Ask.rate(),note:'General tax rate per $100 of assessed value, before exemptions or abatements.',sources:['NJ Division of Taxation']}
    :topic==='data_dates'?{as_of:asOf()}:{properties:Ask.rows().length,streets:Ask.streets().length,capital_programs:AtlasApp.capAsOf()?AtlasApp.capAll().length:null}},
  {name:'start_guide',description:'Start a guided pathway that asks a few questions before recommending: property, business, develop or funding.',
   input_schema:{type:'object',required:['goal'],properties:{goal:{enum:['property','business','develop','funding']}}},ui:true,run:({goal})=>({guide:goal})},
  {name:'request_help',description:'Ask Trenton Forward for an introduction or help. Needs the person to confirm; Trenton Forward staff review every request. Never contacts anyone directly.',
   input_schema:{type:'object',required:['need'],properties:{need:{enum:['intro-program','application','lender','property','other']},property_id:{type:'string'},program_id:{type:'string'},note:{type:'string'}}},requires_confirmation:true,
   run:a=>({needs_confirmation:true,preview:a})},
  {name:'save_to_project',description:'Save properties or a next step to one of the person’s projects. Needs the person to confirm.',
   input_schema:{type:'object',properties:{property_ids:{type:'array',items:{type:'string'}},next_step:{type:'string'},due:{type:'string',format:'date'}}},requires_confirmation:true,
   run:a=>({needs_confirmation:true,preview:a})}];
 const BY=new Map(TOOLS.map(t=>[t.name,t]));
 // "159 to 161 Mercer" -> "159-161 Mercer"
 function normRange(t){return String(t).replace(/\b(\d+)\s*(?:to|through|thru|–|—|-)\s*(\d+)\b/gi,'$1-$2')}
 // the properties a message refers to: addresses written in it, plus "this", "these two", "both" from the conversation
 const RECENT=[];
 function noteProperty(r){if(!r)return;const i=RECENT.indexOf(r[F.id]);if(i>=0)RECENT.splice(i,1);RECENT.unshift(r[F.id]);RECENT.length=Math.min(RECENT.length,6)}
 function resolveProperties(text){const t=normRange(text),ids=[];
  const re=/\b\d+[a-z]?(?:-\d+[a-z]?)?\s+(?:(?:n|s|e|w|north|south|east|west)\.?\s+)?[a-z][a-z.']*(?:\s+[a-z][a-z.']*){0,3}/gi;let m;
  while((m=re.exec(t))){let ws=m[0].split(/\s+/);const cut=ws.findIndex((w,i)=>i>0&&/^(and|or|vs|versus|with|to|compared|compare|sq|square|feet|ft|sf|years?|properties|property|buildings?|these|both|is|are|which|how)$/i.test(w));if(cut>0)ws=ws.slice(0,cut);
   if(ws.length<2)continue;let hit=null;
   const one=h=>{if(!h||!h.length)return null;if(h.length===1)return h[0];const g=Ask.sameAddress(h);return g?g.main:null};
   for(let k=ws.length;k>=2&&!hit;k--){const part=ws.slice(0,k).join(' ');const h=Ask.findAddress(part);hit=one(h);if(!hit&&!h.length){const la=Ask.looseAddress('at '+part);hit=one(la&&la.hits)}}
   if(hit&&!ids.includes(hit[F.id]))ids.push(hit[F.id])}
  const refs=[];if(/\b(these two|those two|both|the two|them)\b/i.test(t))RECENT.slice(0,2).forEach(x=>refs.push(x));
  else if(/\b(this|that|it|the first|the other one|this property|this building|that one)\b/i.test(t)&&RECENT[0])refs.push(RECENT[0]);
  return {written:ids,referenced:refs.filter(x=>!ids.includes(x)),recent:[...RECENT]}}

 // fixed-input checks for every tool (run by the health check)
 async function selfTest(){const out=[],T=async(id,name,args,check)=>{const res={id:'Tool: '+id,q:name+' '+JSON.stringify(args).slice(0,80),status:'pass',got:'',why:[]};
   try{const r=(await call(name,args)).result;const w=check(r);res.got=typeof w==='string'?w:'ok';if(w===false||(typeof w==='string'&&w.startsWith('!'))){res.why.push(String(w).replace(/^!/,'')||'Unexpected result')}}catch(e){res.why.push('Error: '+e.message)}
   if(res.why.length)res.status='fail';out.push(res)};
  const mer=Ask.findAddress('159-161 mercer st'),main=(Ask.sameAddress(mer)||{}).main,m141=Ask.findAddress('141 mercer st')[0];
  await T('resolve a range written with "to"','resolve_address',{text:'159 to 161 Mercer Street'},r=>r.same_building&&r.same_building.records>=2?r.same_building.records+' records, one building':'!no building group');
  await T('resolve without St','resolve_address',{text:'155 north broad'},r=>r.total===1?r.matches[0].address:'!'+r.total+' matches');
  await T('get_property never returns owner names','get_property',{id:main?main[F.id]:''},r=>r.owner_names_shown===false&&!('owner' in r)?r.address+' · '+(r.same_address_records?r.same_address_records.records+' records':'one record'):'!owner field present');
  await T('compare a multi-record address honestly','compare_properties',{ids:[main?main[F.id]:'',m141?m141[F.id]:'']},r=>!r.differences.building_size&&r.summary_points.some(x=>/separate tax records/.test(x))?'no size winner claimed; records explained':'!claimed a size from incomplete records');
  await T('empty lots have no building size','get_property',{id:'NJP-111196023701'},r=>r.building_size_sqft.value===null&&r.size_note?'area kept as a note':'!land area used as floor area');
  await T('search with filters','search_properties',{filters:{uses:['commercial'],min_sqft:2500,max_sqft:10000,urban_enterprise_zone:true},limit:3},r=>r.total>100?r.total+' matches':'!only '+r.total);
  await T('count on a misspelled street','count_properties',{filters:{street:'brod st',uses:['vacant']}},r=>r.total>10?r.total+' vacant on Broad':'!'+r.total);
  await T('nearby','nearby_properties',{id:m141?m141[F.id]:'',radius_ft:600,limit:3},r=>r.total>0?r.total+' within 600 ft':'!none');
  await T('sales agree with the profile','property_sales',{id:m141?m141[F.id]:''},r=>{const ls=Ask.sale(m141[F.id]);return !ls||r.sales.some(x=>x.date===ls.date)?r.sales.length+' sales':'!last sale missing'});
  await T('corridor','corridor_scorecard',{street:'mlk'},r=>r.total>200?r.street+' · '+r.total:'!'+r.total);
  await T('find a street','find_streets',{query:'hamiltn'},r=>r.streets.length&&/Hamilton/.test(r.streets[0].name)?r.streets[0].name:'!no match');
  await T('capital','find_capital',{uses:['historic']},r=>r.total>0?r.total+' programs':'!none');
  await T('capital for a property','capital_for_property',{id:m141?m141[F.id]:''},r=>r.total>0?r.total+' programs':'!none');
  await T('capital for a new food business, no property','capital_for_business',{stage:'new',sector:'food',needs:['startup_costs','equipment']},r=>r.total>0&&r.free_help_total>=0?r.money_total+' money · '+r.free_help_total+' free help':'!none');
  await T('certified-owner programs need the certification','capital_for_business',{stage:'established',needs:['working_capital']},r=>{const C=new Map(AtlasApp.capAll().map(p=>[p.id,p]));const bad=r.money.concat(r.free_help).filter(p=>((C.get(p.id)||{}).certs||[]).filter(Boolean).length);return bad.length?'!'+bad[0].name+' needs a certification':'none shown without it'});
  await T('capital for a business tied to a property','capital_for_business',{stage:'growing',sector:'retail',property_id:m141?m141[F.id]:''},r=>r.matched_on.property?r.total+' programs for '+r.matched_on.property:'!property not used');
  await T('tax rate','get_fact',{topic:'tax_rate'},r=>r.rate_per_100>0?String(r.rate_per_100):'!no rate');
  await T('actions wait for the person','request_help',{need:'lender'},r=>r.needs_confirmation===true?'needs confirmation':'!acted without confirmation');
  return out}
 async function call(name,args){const t=BY.get(name);if(!t)throw new Error('Unknown tool '+name);const res=await t.run(args||{});return {tool:name,args:args||{},result:res,as_of:asOf()}}
 return {list:()=>TOOLS.map(t=>t.name),schemas:()=>TOOLS.map(({name,description,input_schema,requires_confirmation,ui})=>({name,description,input_schema,...(requires_confirmation?{requires_confirmation}:{}),...(ui?{ui_action:true}:{})})),
  call,selfTest,resolveProperties,noteProperty,recent:()=>[...RECENT],normRange}
})();
window.AtlasTools=AtlasTools;
