// Numeric language ids used in backups: id|link code|language tag|own name.
// Factual list taken from JWLManager (MIT, github.com/erykjj/jwlmanager).
const RAW = `0|E|en|English
1|S|es|Español
2|X|de|Deutsch
3|F|fr|Français
4|I|it|Italiano
5|T|pt|Português
6|O|nl|Nederlands
7|J|ja|日本語
8|AU|abn|Abua
9|AC|ach|Acholi
10|AF|af|Afrikaans
11|AL|sq|shqip
12|AM|am|አማርኛ
13|AI|ami|阿美語
14|A|ar|العربية
15|R|hyw|Արեւմտահայերէն
16|AE|as|Assamese
17|AS|aii|Assyrian
18|IE|teo|Ateso
19|AR|bm|Bamanakan
20|BM|ybb|Dschang
21|AO|bci|Wawle
22|BH|bfa|Bari
23|BS|bas|Basaa (Kamerun)
24|BA|bsq|Bassa (Liberia)
25|AK|btx|Batak (Karo)
26|OI|or|Odia
27|BT|bbc|Batak (Toba)
28|EN|bez|Bena
29|BE|bn|Bengali
30|IK|bhw|Biak
31|BI|bcl|Bicol
32|LM|bi|Bislama
33|BO|bum|Bulu
34|BR||Braille
35|BK|bkd|Bukidnon
36|BL|bg|български
37|BU|my|Myanmar
38|CB|km|Cambodian
39|CV|ceb|Cebuano
40|CC|cbk|Chavacano
41|CM|ch|Chamorro
42|CN|ny|Chichewa
43|CH|cmn-Hant|中文繁體（國語）
44|CHP||Chinese Phonetic
45|CG|toi|Chitonga
46|CK|cjk|Chokwe
47|CW|bem|Cibemba
48|NM|mwn|Cinamwanga
49|CT|tog|Chitonga (Malawi)
50|CY|crk-latn|nēhiyawēwin
51|CR|ht|Kreyòl ayisyen
52|C|hr|hrvatski
53|B|cs|čeština
54|D|da|Dansk
55|DK|nij|Dayak Ngaju
56|MD|mbd|Dibabawon
57|DI|din|Dinka
58|DA|dua|Douala
59|ED|bin|Edo
60|EF|efi|Efịk
61|ES||Esperanto
62|ST|et|eesti
63|EW|ee|Eʋegbe
64|FA|fat|Mfantse
65|FR|fo|Føroyskt
66|FN|fj|vakaViti
67|FI|fi|suomi
68|GA|gaa|Ga
69|GB|gil|Kiribati
70|GY|nyf|Giryama
71|GO|goa|Goro
72|G|el|Ελληνικά
73|GL|kl|Kalaallisut
74|GI|gug|guarani
75|GU|gu|Gujarati
76|EG|guw|Gungbe
77|ND|sd|سِنڌي
78|HK|cnh|Chin (Hakha)
79|HA|ha|Hausa
80|HW|haw|ʻŌlelo Hawaiʻi
81|HY|hay|Ekihaya
82|Q|he|עברית
83|HR|hz|Otjiherero
84|HV|hil|Hiligaynon
85|HI|hi|हिंदी
86|MO|ho|Hiri Motu
87|HO|aji|Ajië
88|HU|hul|Vula’a
89|H|hu|magyar
90|IA|iba|Iban
91|IG|ibg|Ibanag
92|IC|is|íslenska
93|ID|idu|Idoma
94|IF|ifk|Ifugao
95|AA|igl|Igala
96|IB|ig|Igbo
97|IJ|ijc|Ijaw
98|IL|ilo|Iloko
99|IN|id|Indonesia
100|IU|iu|ᐃᓄᒃᑎᑐᑦ
101|GC|ga|Gaeilge
102|IR||Iroquois
103|IS|iso|Isoko
104|IT|its|Itsekiri
105|IV|ivv|Ivatan
106|JA|jv|Jawa
107|AH|kac|Kachin
108|KL|kck-x-kl|Kalanga (Botswana)
109|KJ|kln|Kalenjin
110|KA|kn|Kannada
111|KR|ksw|Karen (S'gaw)
112|KE|uar|Tairuma
113|KC||Ketchi
114|KS|kha|Khasi
115|KB|kam|Kikamba
116|KD|kqn|Kikaonde
117|KG|kwy|Kikongo
118|KQ|ki|Gĩkũyũ
119|KU|lu|Kiluba
120|KK|nyy-x-kk|Kinyakyusa
121|YW|rw|Ikinyarwanda
122|IY||Kinyiha
123|RU|run|Ikirundi
124|KI|kss|Kisiei
125|II|guz|Kisii
126|KV|kjd|Kiwai
127|KN|knn|Konkani (Kannada)
128|KT|gom|Konkani (Romi)
129|KO|ko|한국어
130|OS|kos|Kosraean
131|KP|xpe|Kpelle
132|UN|cuk|dule
133|KH|ukw|Kwale
134|WG|kwn|Rukwangali
135|KY|kj|Oshikwanyama
136|KW|kwf|Kwara'ae
137|LN|laj|Lango
138|LA|lo|ລາວ
139|LF|dhv|Drehu
140|LI|ln|Lingala
141|L|lt|lietuvių
142|OM|lom|Loma
143|LC|lch|Luchazi
144|LU|lg|Luganda
145|LG|lgg|Lugbara
146|LY||Luhya
147|LK|bxk|Bukusu
148|LB|nyd|Olunyole
149|LH|lsm|Samia
150|LW|lwg|Kiwanga
151|LO|luo|Dholuo
152|LS|lus|Mizo
153|LV|lue|Luvale
154|MS|mas|Maasai
155|MC|mk|македонски
156|MU|mdh|Maguindanao
157|MG|mg|Malagasy
158|ML|ms|Melayu
159|MY|ml|Malayalam
160|MT|mt|Malti
161|MI|mni|Manipuri
162|MN||Mansaka
163|MA|mi|Te Reo Māori
164|OL|rag|Luragooli
165|MW|mrw|Maranaw
166|MR|mr|मराठी
167|RE|nen|Nengone
168|MQ|mqm|Marquisien (Hiva Oa)
169|MH|mh|Kajin M̦ajel̦
170|MB|msb|Masbateno
171|CE|mfe|Kreol Morisien
172|ME|men|Mɛnde
173|UU|mer|Kĩmĩĩrũ
174|MK|kg|Kikongo (Rép. dém. du congo)
175|MM|mos|Moore
176|NA|naq-x-na|ǀApakhoen gowab
177|NR|na|Nauruan
178|OD|ng|Oshindonga
179|NE|ijs|Nembe
180|NP|ne|नेपाली
181|MP|tpi|Tok Pisin
182|NI|nia|Nias
183|NN|niu|Faka-Niue
184|N|no|Norsk
185|NU|nup|Nupe
186|YM|nym|Nyamwezi
187|NY|nih|Nyiha
188|NZ|nzi|Nzema
189|OG|ogo|Khana
190|OK||Oshikuambi
191|OT|tll|Ɔtɛtɛla
192|PU|pau|Palauan
193|PM|pam|Pampango
194|PN|pag|Pangasinan
195|PA|pap|Papiamentu (Kòrsou)
196|ZN|zne|Zande
197|PR|fa|فارسی
198|P|pl|Polski
199|PP|pon|Ponapean
200|PJ|pa|Punjabi
201|RA|rar|Reo Rarotonga
202|M|ro|Română
203|OR|swb-x-or|Mahorian (Arabic)
204|RN|rng|Xironga
205|RO|rtm|Rotuạm ta
206|RR|nyn|Runyankore
207|U|ru|Русский
208|RT|ttj|Rutoro
209|SA|war|Waray-Waray
210|ZA||Sambal
211|SM|sm|Faa-Samoa
212|SG|sg|Sango
213|SE|nso|Sepedi
214|SB|sr-Cyrl|српски (ћирилица)
215|ER|srr|Seereer
216|SU|st|Sesotho (Lesotho)
217|SC|crs|Kreol Seselwa
218|CA|sn|Shona
219|SK|loz|Silozi
220|SN|si|Sinhala
221|V|sk|slovenčina
222|SV|sl|slovenščina
223|SP|pis|Solomon Islands Pidgin
224|SO|so|Soomaali
225|SR|srn|Sranantongo
226|UK|suk|Kisukuma
227|SD|su|Sunda
228|SW|sw|Kiswahili
229|ZS|swc|Kiswahili (Congo)
230|Z|sv|Svenska
231|TG|tl|Tagalog
232|TH|ty|Tahiti
233|AT|dav|Kidawida
234|TL|ta|தமிழ்
235|TA|tsg|Tausug
236|TU|te|Telugu
237|SI|th|ไทย
238|TT|nmf|Tangkhul
239|CI|ctd|Chin (Tedim)
240|TI|ti|ትግርኛ
241|TV|tiv|Tiv
242|TR|tqo|Toaripi
243|OE|tkl|Faka-Tokelau
244|TO|to|Faka-Tonga
245|TE|chk|Fósun Chuuk
246|SH|lua|Tshiluba
247|TS|ts|Xitsonga
248|TN|tn|Setswana
249|TB|tum|Chitumbuka
250|TK|tr|Türkçe
251|VL|tvl|Tuvalu
252|TW|tw|Twi
253|K|uk|українська
254|UB|umb|Umbundu
255|UD|ur|اُردو
256|UR|urh|Urhobo
257|VE|ve|Luvenda
258|VT|vi|Việt
259|WA|wls|Faka'uvea
260|W|cy|Cymraeg
261|WO|wo|Wolof
262|XO|xh|IsiXhosa
263|YA|yao|Chiyao
264|YP|yap|Waab
265|YG|yer|Tarok
266|Y||Yiddish
267|YR|yo|Yorùbá
268|ZU|zu|IsiZulu
269|GK|kek|Q’eqchi’
270|AY||Bahasa Melayu
271|GE|ka|ქართული
272|LD|lun|Lunda
273|OA|om|Afaan Oromoo
274|PK|pwo|Karen (Pwo Western)
275|KIM|kmb|Kimbundu
276|BQ|eu|Euskara
277|CQ|cak|Kaqchikel (Sololá)
278|AN|cat|català
279|CHS|zh|中文
280|GJ||Guajiro
281|GR||Guragigna
282|KAM|ktb|Kambata
283|IP||Kipare
284|AB|lam|IciLamba
285|LT|lv|latviešu
286|MZ|mam|mam
287|MQN|mrq|Marquisien (Nuku Hiva)
288|DU|byv|Bangangté
289|NG|sba|Ngambay
290|OV||Ovambo
291|PL|fuc|Pulaar
292|QU|quz|quechua (Cusco)
293|QC|quc|quiché
294|PS|sml|Samal
295|DM|sid|Sidaamu Afoo
296|AW|tsc|ciTshwa
297|HM|hmn|Hmoob Dawb
298|RD|kmr-x-rd|Kurdî (Kurmancî)
299|QI||Quichua
300|RHG|rm-x-rhg|Romansh (Grishun)
301|RH|rm-x-rh|Rumantsch (Ladin)
302|RHS|rm-x-rhs|romontsch (sursilvan)
303|SHA|shn|Shan
304|AJ|az-Cyrl|Aзәрбајҹан (кирил әлифбасы)
305|KAB|kbp|Kabɩyɛ
306|KEK|pdu|Kayan
307|TAT|tt|татар
308|BY|bxr|буряад
309|GBA|gba|Gbaya
310|NV|nv|Diné Bizaad
311|OB|mlu|Toabaita
312|ON|moe|Montagnais
313|OU|mua|Moundang
314|RM|rmn-x-rm|romane (Makedonija)
315|RV|rug|Roviana
316|WL|wal|Wolayttattuwaa
317|MIS|miq|miskitu
318|AZ|kk|қазақ
319|UG|ug-cyrl|Уйғур (кирилл йезиғи)
320|KZ|ky|кыргыз
321|AP|ay|Aymara
322|DT|dak|Dakota
323|EA|enq|Enga
324|NC|caq|Nicobarese
325|KX||Kitaita
326|LP|se|sámegiella (davvi)
327|AD|ady|адыгабзэ
328|KHK|kjh|хакас
329|YK|sah|сахалыы
330|KHA|mn|монгол
331|MAR|mhr|марий
332|CU|cv|чӑвашла
333|KAD|dtp|Dusun
334|JC|jac-x-jc|poptí
335|KAN|knj|akateko
336|LAH|lhu|Laˇhuˍ hkawˇ
337|KND|kex|कोंकणी (देवनागरी)
338|ABK|ab|аԥсуа
339|JL|dyu|Jula
340|LIS|lis|ꓡꓲ-ꓢꓴ
341|ZR|dje|Zarma
342|BB|bba|Baatɔnum
343|OSS|os|ирон
344|FU|ffm|Fulfulde (Maasina)
345|PT|pmt|Paumotu
346|LR|ldi|Kilari
347|KBY|kab|Taqbaylit
348|KBR|kbd|адыгэбзэ
349|BAL|krc|къарачай-малкъар
350|RDA|ckb|کوردی سۆرانی
351|KUK|tcz|Chin (Kuki)
352|LE|ngl|Elomwe
353|MAC|vmw|Emakhuwa
354|UE|nus|Thok Nath
355|SEN|seh|Cisena
356|TJ|tg|тоҷикӣ
357|UZ|uz-Cyrl|ўзбекча
358|DR|rnd|Uruund
359|NW|new|नेवारी
360|ET|btg|ˈBhɛtɩgbʋʋ
361|CO|chw|Etxuwabo
362|VI|tyv|тыва
363|ZO|czt|Chin (Zotung)
364|PJN|pnb|پنجابی (شاہ مُکھی)
365|MOR|mgd|Moru
366|NB|nmq|Nambya
367|DG|ada|Dangme
368|FF|gur|Farefare
369|KIN|nnb|Kinande
370|KIT|ktu-x-kit|Kituba
371|LIN|ngc|Lingombe
372|LOM|lol|Lɔmɔngɔ
373|ORR|swb-x-orr|Shimaore (Alifuɓe)
374|KIP|pem|Kipende
375|BEL|be|беларуская
376|ALT|alt|алтай
377|BLN|ban|Bali
378|TM|tk-Cyrl|түркмен (кириллица)
379|DO|dyo|Jóola
380|FO|fon|Fɔngbe
381|FD|fub|Fulfulde (Kamerun)
382|GN|gkn|Gokana
383|IBI|yom-x-ibi|Ibinda
384|IH|ish|Esan
385|TCR|pov|Kriol di Gine-Bisau
386|CRM|rmc-x-crm|Romany (Czech Republic)
387|SL|shk|Shilluk
388|SBO|sr-Latn|srpski (latinica)
389|RI|rop|Kriol
390|MSH|shr|Mashi
391|NGK|nga|Ngbaka
392|KSN|sop|Kisongye
393|REA|hy|Հայերեն
394|GCS|gd|Gàidhlig
395|TOR|sda|Toraja
396|KM|kpv|коми
397|LZ|lez|лезги
398|HE|ce|нохчийн
399|RCR|rcf|Kréol Rénioné
400|EZ|myv|эрзянь
401|MAZ|mau|énná
402|MOK|mdf|мокшень
403|TZE|tzh|tseltal
404|TZO|tzo|tsotsil
405|UM|udm|удмурт
406|ING|inh|гІалгІай
407|MAA|mrh|Chin (Mara)
408|TRN|tuv|Ng'aturkana
409|NK|nyk|Nyaneka
410|GZ|gag-x-gz|гaгaуз
411|GMA||Guaymi (Atlantic)
412|WY|guc|Wayuunaiki
413|FT|fud|Fakafutuna
414|BAK|ba|башҡорт
415|RDC|kmr-Cyrl|К′öрди Кöрманщи (Кирили)
416|FS|fy|Frysk
417|MAY|yua|maaya
418|AV|av|магӀарул
419|LAD|lld-x-lad|Ladin de Gherdëina
420|ASL|ase|American Sign Language
421|QUB|qu|Quechua (Bolivia)
422|TOB|tob|toba
423|SKL|skg-x-skl|Sakalava
424|TNK|xmv|Tankarana
425|TOT|top|totonaco
426|VZ|skg-x-vz|Vezo
427|MTU|meu|Motu
428|PAA|pap-x-paa|Papiamento (Aruba)
429|LHK|koo|Lhukonzo
430|HUV|huv|ombeayiiüts
431|MX|mco|ayuk
432|TJO|toj|tojol-abʼal
433|AJR|az|Azərbaycan
434|TSC|tcs|Tores Streit Kriol
435|ZPI|zai|diidxazá
436|ZPX|zpd|Dillexhon
437|ZPV|zav|didza xhidza
438|ELI|lir|Liberian English
439|BTS|bmm|Betsimisaraka Avaratra
440|TTP|tdt|Tetun Dili
441|MRB|mpg|Marba
442|CHL|ctu|ch'ol
443|NHT|ncj|náhuatl del norte de Puebla
444|POK|pko|Pokot
445|TRH|tar|ralámuli
446|TRS|tsz|Purépecha
447|MBK|mhw|Thimbukushu
448|IGE|ige|Igede
449|QUA|quy|Quechua (Ayacucho)
450|LSA|aed|lengua de señas argentina
451|AUS|asf|Auslan (Australian Sign Language)
452|LSB|bzs|Língua brasileira de sinais
453|BSL|bfi|British Sign Language
454|SCH|csg|lengua de señas chilena
455|LSC|csn|lengua de señas colombiana
456|CSE|cse|český znakový jazyk
457|DSL|dsl|Dansk tegnsprog
458|NGT|dse|Nederlandse Gebarentaal
459|SEC|ecs|lengua de señas ecuatoriana
460|STD|eso|eesti viipekeel
461|FID|fse|suomalainen viittomakieli
462|LSF|fsl|Langue des signes française
463|DGS|gsg|Deutsche Gebärdensprache
464|HDF|hsh|magyar jelnyelv
465|ISL|ise|Lingua dei segni italiana
466|JSL|jsl|日本手話
467|KSL|kvk|한국 수화
468|LSM|mfs|lengua de señas mexicana
469|NDF|nsl|Norsk tegnspråk
470|LSP|pys|lengua de señas paraguaya
471|SPE|prl|lenguaje de señas peruano
472|PDF|pso|polski język migowy
473|LSQ|fcs|Langue des signes québécoise
474|RSL|rsl|русский жестовый
475|LSE|ssp|lengua de signos española
476|LSV|vsl|lengua de señas venezolana
477|PH|ps|پښتو
478|MWI|mwv|Mentawai
479|LX|lb|Lëtzebuergesch
480|MDI|mhi|Madi
481|LSN|ncs|lenguaje de señas nicaragüense
482|RMS|rmc-sk|romanes (vichodno Slovačiko)
483|RMO|rmc-x-rmo|Romany (Olah)
484|NHG|ngu|náhuatl de guerrero
485|TLN|tcf|me̱ʼpha̱a̱
486|NDA|ndc|Cindau
487|DGR|os-x-dgr|дигорон
488|TZU|tzj|tzʼutujil
489|BLF|bla|Siksikáíitsi'powahsini
490|GSL|gss|Ελληνική Νοηματική Γλώσσα
491|NOR|ojb-x-nor|Anishinaabemowin
492|NOS|ojb-x-nos|ᐊᓂᔑᓈᐯᒧᐎᓐ
493|LJ|leh|Cilenje
494|QUN|que|Quechua (Ancash)
495|OC|crm-x-oc|Cree Omushkego (Roman)
496|QSL|isr|שפת סימנים ישראלית
497|NAG||Naga
498|RWG||Rawang
499|AKA|ahk|Akha
500|FLM|cfm|Chin (Falam)
501|KYH||Kayah
502|MON||Mon
503|SNG||Chin (Senthang)
504|WAM|prk|Vax
505|XV|xav|A'uwẽ mreme
506|TSL|tss|台灣手語
507|VSL|svk|slovenský posunkový jazyk
508|BSN|bs|bosanski
509|ZSL|zib|Zimbabwe Sign Language
510|LSL|lsl|latviešu zīmju valoda
511|AGC|agu|Chalchitec
512|AMZ||Amuzgo
513|CCM||Cochimi
514|CCP||Cocopa
515|CCT||Cuicatec
516|CHJ|cac|chuj
517|CHO|coz|Chocho
518|CHT|ctp|Chatino
519|CLT|chf|yokotʼan
520|CLX|chd|lataiki
521|CMC||Chichimec
522|CNT||Chinantec
523|COR|crn|cora (el nayar)
524|GRJ||Guarijío
525|HCH|hch|wixárika
526|HST|hus|tének
527|IXC||Ixcatec
528|IXL|ixl|ixil
529|JCL|jac-x-jcl|Jacaltec
530|KAI||Kamia
531|KKP||Kickapoo
532|KLW|klb|Kiliwa
533|LCN||Lacandon
534|MTL||Matlatzinca
535|MTZ||Motozintlec
536|MXG|mxv|tu’un sâví
537|MXO|jmx|Tu̱ʼun ndaʼví
538|MYO|mfy|yoremnok'ki
539|MZH|maz|jñatrjo
540|NHH|nch|náhuatl de la huasteca
541|NHV|nhk|náhuatl de Veracruz
542|OCL||Ocuiltec
543|OTM|ote|Ñañu
544|PAI||Paipai
545|PAM|pmz|Pame (South)
546|PIM||Pima
547|PPG|ood|O'odham (Tohono) 
548|NGM|pls|ngigua de San Marcos Tlacoyalco
549|PPU|poi|popoluca de la Sierra
550|SER||Seri
551|TEC||Teco
552|TP||Tepehua (Tlachichilco)
553|TPN||Tepehuan (Southeastern)
554|TQ||Trique
555|YQ|yaq|jiiak noki
556|ZQ||Zoque
557|PSL|lsp|lenguaje de señas panameño
558|BEA|ron-x-bea|Beas
559|LL|lln|Lele
560|LVA|rmy-x-lva|romani (lovári, Ungriko Them)
561|MSR|msr|монгол дохионы хэл
562|OKP|oke|Okpe
563|KUR|kuj|Kuria
564|SHU|jiv|shuar
565|AGR|agr|awajun
566|SCR|csr|lengua de señas costarricense
567|GMP||Guaymi (Pacific)
568|KLK|xal|хальмг
569|KSI|xki|Kenyan Sign Language
570|ZPD|zab|ditsa
571|ZPG|zpg|dîdzrie’
572|ZPL|zpa|diitza
573|ZPM|ztp|diʼste Loxich
574|ZPT|zpf|zapoteco de Quiatoni
575|ZPC|zpj|ditz zea
576|DRG|dar|дарган
577|ISG|isg|Irish Sign Language
578|KMK|kum|къумукъ
579|LAK|lbe|лакку
580|LGP|psr|Língua Gestual Portuguesa
581|LUC|acf|Kwéyòl (Patwa)
582|TBN|tab|табасаран
583|TWK|tw-x-twk|Twi (Akuapem)
584|TWS|tw-x-tws|Twi (Asante)
585|UZR|uz-Latn|o‘zbekcha (lotincha)
586|MOU|mse|Moussey
587|NNG|nnc|Nangjere
588|SSL|swl|Svenskt teckenspråk
589|LTS|lls|lietuvių gestų
590|CMG|zdj|Shikomori (Ngazidja)
591|SNK|snk|Soninke
592|SAS|sfs|South African Sign Language
593|UGA|ug-x-uga|ئۇيغۇر تىلى ‏(‏ئەرەب يېزىقى‏)‏‏‏‏
594|GRF|cab|Garifuna
595|LWX|pdt|Plautdietsch
596|MYG|yan|mayangna
597|GZR|gag-x-gzr|gagauz (latin)
598|WC|cwd-x-wc|Nîhithawîwin
599|JU|pga|Arabi Juba
600|SRM|srm|Saamakatöngö
601|GIB|gui|Guaraní boliviano
602|INI|inl|Bahasa Isyarat Indonesia
603|SSU|sgn-SR|Surinaamse Gebarentaal
604|NZS|nzs|New Zealand Sign Language
605|BVL|bvl|lengua de señas boliviana
606|BRI|bzd|bribri
607|CRB|car-x-crb|Kariʼnia
608|NBL|nr|IsiNdebele
609|NHC|ncx|náhuatl del centro
610|SWI|ss|SiSwati
611|CTC|crh-x-ctc|къырымтатар (кирилл)
612|CTR|crh-x-ctr|Crimean Tatar
613|OCS|crm-x-ocs|Cree Omushkego (Syllabics)
614|KUA|ksd|Tinata Tuna
615|BLS|bqn|български жестомимичен език
616|SBS|sgn-RS|srpski znakovni jezik
617|WCS|cwd-x-wcs|ᓀᐦᐃᖬᐁᐧᐃᐧᐣ
618|CYS|crk-x-cys|ᓀᐦᐃᔭᐁᐧᐃᐧᐣ
619|CSL|csl|中国手语
620|NGL|nba|Ngangela
621|PTJ|pjt|Pitjantjatjara
622|SGS|sgg|Deutschschweizer Gebärdensprache
623|SBF|sfb|Langue des signes belge francophone
624|CEC|bzk|Central American English Creole
625|VGT|vgt|Vlaamse Gebarentaal
626|LSG|gsm|lenguaje de señas guatemalteco
627|TTM|mzc|Tenin’ny Tanana Malagasy
628|RPN|rap|rapa nui
629|SZJ|sgn-SI|slovenski znakovni jezik
630|MXC|mio|saʼan xiñi saví
631|MXN|xtd|ñutnuu
632|MXT|meh|saʼan savi
633|SIL|tsq|ภาษามือไทย
634|MSL|sgn-MW|Chinenero Chamanja cha ku Malawi
635|ALQ|alq|Anishinàbemowin
636|JWK|whg|Yuwei
637|KMP|koi|коми-пермяцкӧй
638|MLP|med|Melpa
639|ORK|okv|Orokaiva
640|YC|csw-x-yc|Ininîmowin
641|YCS|csw-x-ycs|ᐃᓂᓃᒧᐏᐣ
642|FSL|psp|Filipino Sign Language
643|NGB|gym|ngäbere
644|CBS|csf|lenguaje de señas cubano
645|OGS|asq|Österreichische Gebärdensprache
646|CIN|nya|Cinyanja
647|CPC|kpc|Curripaco
648|EMB|cto|embera katio
649|MPD|arn|mapudungun
650|WCH|wlv|wichi
651|SSP|es-ES|español (de España)
652|SHO|hds|lenguaje de señas hondureño
653|KMY|kyk|Kamayo
654|KUM|kue|Kuman
655|IKN|akl|Inakeanon
656|KNR|krj|Kinaray-a
657|UZA|uz-Arab|Uzbek (Arabic)
658|NAN|gld|нанай
659|WLN|woe|Woleaian
660|ACH|acr|achi
661|AZA|kk-Arab|قازاق ٴتىلى (ارابشا جازۋى)
662|ADH|adh|Dhopadhola
663|FTL|ddg|Fataluku
664|MKS|mkz-x-mks|Makasae
665|MMB||Mambae
666|ODW|otw|Nishnaabemwin
667|SLM|mzy|Língua de Sinais Moçambicana
668|NBZ|nd|Ndebele (Zimbabwe)
669|PIC|pri|Paicî
670|XRC|ane|Xârâcùù
671|AHK|cni|ashaninka
672|HZJ|csq|hrvatski znakovni jezik
673|JCR|jam-x-jcr|Patwa
674|KRI|kri|Krio
675|MHK|moh|Kanien'kéha
676|MLN|bxc|Molengue
677|SRI|hns|Sarnami Hindoestani
678|TMN|tem|Themne
679|CHN|nan-x-chn|Min Nan (Quanzhou)
680|MWL|mgr|Cimambwe-Lungu
681|TND|tdx|Tandroy
682|RNY|diu|Rumanyo
683|PLG|plg|pilagá
684|QIS|qus|quichua (Santiago del Estero)
685|ABN|abx|Abaknon
686|ARO|aia|Arosi
687|AKN|djk|Okanisitongo
688|AYW|nfl|Ayiwo
689|BAU|bxa|Bauro
690|GTN|toh|Gitonga
691|IBL|ibl|Ibaloi
692|KNY|kne|Kankanaey
693|KWA|kwd|Kwaio
694|MLG|mln|Malango
695|DAR|prs|دری
696|NTU|ntu|Natügu
697|ABB|aba|Abɛ
698|ATI|ati|Akie
699|GUR|gxx|wɛ
700|MBD|mck|Mbunda
701|RMB|rmn-x-rmb|романи (България)
702|TPR|tui|Toupouri
703|YCB|daf|Yaoba
704|NSL|nsp|नेपाली साङ्केतिक भाषा
705|LMG|rms|Limbajul semnelor românesc
706|BMU|bmq|Boomu
707|BNK|bfn|Bunak
708|KEM|kem|Kemak
709|NTE|nxa|Nauete
710|NYU|nyu|Cinyungwe
711|SOL|sby|Cisoli
712|WMO|wmh|Waimoa
713|VRU|vro|võro
714|HSL|hks|香港手語
715|MKO|mkz-x-mko|Makasae (Ossu)
716|MMA|mgm-x-mma|Mambae (Aileu)
717|MME|mgm-x-mme|Mambae (Ermera)
718|MMS|mgm-x-mms|Mambae (Ainaro and Same)
719|MAP|mop|T'an
720|NEN|nse|Cinsenga
721|SYL|syl-x-syl|Sylheti (Bengali)
722|TKC|tr-Cryl|Turkish (Cyrillic)
723|BDY|sdo|Bidayuh (Bukar)
724|DGA|dga|Dagaare
725|MJK|mfv|Manjaku
726|QIC|qug|quichua (chimborazo)
727|QII|qvi|quichua (imbabura)
728|QIP|qvz|quichua (pastaza)
729|QIT|quw|quichua (tena)
730|HLA|hla|Halia
731|NKM|nuq|Nukumanu
732|SFC|sef|Senoufo (Cebaara)
733|TCN|tca|Ticuna
734|WMA|rob|Waima
735|SHC|shp|shipibo-conibo
736|ZAS|zsl|Zambian Sign Language
737|CNO|chj|jújmi kiʼtsa köwɨ̱
738|RGS|drg|Momogun
739|SLS|sqs|Sri Lankan Sign Language
740|DWW|dww|Dawawa
741|BIM|xml|Bahasa Isyarat Malaysia
742|BUS|sgn-MM|Myanmar Sign Language
743|RMG|rmn-x-rmg|Ρομανί (Νότια Ελλάδα)
744|YON|yon|Yonggom
745|CPI|cce|Txitxopi
746|MWM|mgh|Makhuwa-Meetto
747|MKD|kde|Makonde
748|LSU|ugy|lengua de señas uruguaya
749|CAB|cjp|cabécar
750|IMN|ium|Iu-Mienh
751|KAZ|kzj|Kadazan
752|ALU|alz|Alur
753|BMB|bmb|Kibembe
754|BDZ|bja|Ebudza
755|BSG|buf|Bushoong
756|DNS|dez|Londengese
757|KYK|kny|Ciin-kanyok
758|LND|led|Baledha
759|MBL|mdp|Gimbala
760|SGA|sng|Kisanga
761|SGM|soe|Losongomino
762|YAK|yaf|Iyaka
763|YNS|yns|Yansi
764|YMB|yom-x-ymb|Kiyombe
765|SBR|saq|Sampur
766|CGW|toi-zw|Chitonga (Zimbabwe)
767|KLZ|kck-x-klz|Kalanga (Zimbabwe)
768|GLC|gl|Galego
769|VLC|ca-x-vlc|valencià
770|ALS|sqk|shqipe e shenjave
771|INS|ins|Indian Sign Language
772|MYW|mny|Emanyawa
773|GHB|guh|guahibo
774|PMN|aoc|pemon pe
775|PRA|pid|huo̧ttö̧ja̧
776|PME||Pumé
777|WRO|wba|warao
778|YKP|yup|yukpa
779|RDU|kmr-x-rdu|Kurdî Kurmancî (Kavkazûs)
780|KGL|ktu-x-kgl|Kikongo ya leta
781|LGA|lea|Lega
782|MNN|kg-x-mnn|Kimanianga
783|NGN|ngb|Ngbandi (ya Nɔrdi)
784|TEK|tek|Kiteke (Congo Kinshasa)
785|TPO|jw-tpo|Português (Portugal)
786|RMN|rmn-x-rmn|Ρομανί (Βόρεια Ελλάδα)
787|MAI|mzi|Mazatec (Ixcatlán)
788|MAJ||Mazatec (Jalapa de Díaz)
789|MAN||Mazatec (Mazatlán)
790|MAS|vmp|Mazatec (Soyaltepec)
791|CNL||Chinantec (San Juan Lalana)
792|CNQ||Chinantec (San Juan Quiotepec)
793|CNU||Chinantec (Usila)
794|CNV||Chinantec (Valle Nacional)
795|AMG|amu|ñoomndaa
796|GRZ|gkp|Kpɛlɛɛwoo
797|TER|ter|Terêna
798|MCS|mbc|Makusi
799|SUS|sus|Soso xui
800|MKE|emk|Maninkakan
801|PMR|nds|Pomerisch
802|QUH|qvw|quechua wanca
803|PLR|fuf|Pular
804|SAR|mwm|Sar
805|JAR|jra|Jarai
806|RDE||Rade
807|SLV|hab|Ngôn ngữ ký hiệu Việt Nam
808|KPM|kpg|Kapingamarangi
809|NKR|nkr|Nukuoro
810|LAS|sgn-AO|Língua angolana de sinais
811|LLB|leb|Lala-Bisa
812|RMP|rml-RU|романы (русска рома)
813|BTD|btd|Pakpak
814|SGR|sxn|Sangir
815|GRC|gux|Gulmancema
816|KHN|sbs|Kuhane (Subiya)
817|BZK|bzj|Bileez Kriol
818|DKA|knx|Dayak Ahe
819|MGR|mrv|Mangareva
820|XPA|pdc|Pennsylvania Dutch (Deitsh)
821|ALN|apc|العربية (اللهجة اللبنانية)
822|ABU|abz|Alor Abui
823|ADZ|arq|Arabic (Algeria)
824|AMO|ary|العربية (الدارجة المغربية)
825|ATN|aeb|العربية (الدّارجة‏ ‏التّونسيّة)
826|HSK|hrx|Hunsrik
827|TAL|vec|Talian
828|QUL|qub|Quechua de Huánuco (Huallaga)
829|GHS|gse|Ghanaian Sign Language
830|RMA|rmy-AR|Romanes Kalderash
831|LLO|llb|Ilolo
832|GAR|grt-x-gar|Garo (Abeng)
833|GAA|grt-x-gaa|Garo (Achik)
834|LTG|ltg|Latgalīšu
835|TCH|shi|Tachelhit
836|TMZ|tzm|Tamazight
837|MXA||Mixtec (Apoala)
838|MXM||Mixtec (Mitlatongo)
839|MXX||Mixtec (Nuxaá)
840|MXP||Mixtec (Peñoles)
841|PQM|poh|poqomchi'
842|SVN|sva-x-svn|ჟიბე ლუშნუ
843|MGL|xmf|მარგალური
844|IPN|esi|Inupiatun (North Alaskan)
845|SIE|tts|อีสาน
846|LKT|lkt|Lakotiya
847|CBL|sgn-KH|Cambodian Sign Language
848|TYW|car-x-tyw|Tilewuyu
849|TEB|nzu|Teke (Congo Brazzaville)
850|AHN|aha|Aɣɩnda
851|AYN|any-GH|Anyin (Sanvi)
852|DGB|dag|Dagbanli
853|GNJ||Gonja
854|KSM|xsm|Kasem
855|KKB||Konkomba
856|KUS|kus|Kusaal
857|SHW|sfw|Sehwi
858|TMR|tk|türkmen
859|LSS|esn|lengua de señas salvadoreña
860|OTS|ots|ñätho
861|TLY|tly-x-tly|Toloş
862|RMC|rmn-cyrl|романе (Македонија) кирилица
863|SST||Sisaala (Tumulung)
864|ABE|omb|Ambae (East)
865|APM|app|Apma
866|EFN|llp|Efate (North)
867|EFS|erk|Efate (South)
868|HNO|lml|Hano
869|LNK|tnl|Lenakel
870|PMA|pma|Paama
871|BTA|bzc|Betsimisaraka Atsimo
872|DMR|naq-x-dmr|Damara
873|ATY|tay|Tayal
874|BNN|bnn|布農語（南部）
875|PWN|pwn|Payuan
876|PYM|pyu|Pinuyumayan
877|RKI|dru|Drekay
878|TRK|trv-x-trk|Truku
879|YMI|tao|Yami
880|BTK|bts|Batak (Simalungun)
881|MDR|mad|Madura
882|CHW|nan-x-chw|閩南語（台灣）
883|TEW|twx|Ciutee
884|ARH|arh|Arhuaco
885|MCG|mbn|Hitnu
886|WNM||Woun Meu
887|PAZ|pbb|nasa yuwe
888|CGA|tso-ZW|Xichangana (Zimbabwe)
889|AJA|azb|آذربايجانى (عربى)
890|CSC|co|Corsu
891|KMN|kxm|ขแมร์เสียม
892|NKY|nka|Nkoya
893|QIB|qu-x-qib|quichua (chibuleo)
894|SLN|nbs|Namibian Sign Language
895|BSH|buc|Kibushi
896|OTE|otm|ñuhü
897|IAA|iai|Iaai
898|KWN|kdk|Kwényï
899|YNG|nua|Yuanga
900|CMU|cam|Cemuhî
901|EZM|en-ZM|English (Zambia)
902|AZG|azg|Amuzgo (Oaxaca)
903|CRS|sgn-cf|Central African Republic Sign Language
904|LSI|sgn-CI|Langue des signes ivoirienne
905|RML|rmy-AL|rome (shqipëri)
906|HSV|hus-x-hsv|tének de Veracruz
907|SGH|sgh|шуғнонӣ
908|NKN|nyy-x-nkn|Kyangonde
909|MNO|mev|Máá
910|KRK|kaa|қарақалпақ
911|RMR|rmy|Rromani (România)
912|UBM|aoz|Timor Dawan
913|SAL|loe|Saluan
914|AMA|mqj|Mamasa
915|KRY|tt-x-kry|керәшен татар
916|SPL|nso-x-spl|Sepulana
917|DDL|dic|Dida (Lakota)
918|CKE|chr|Cherokee
919|GCR|gcf|Kréyòl Gwadloup
920|GNC|gcr|Kréyòl gwiyanè
921|YU|esu|Central Alaskan Yupik
922|QNJ|kjb|q'anjob'al
923|ILA||Ila
924|WNZ|wuu-x-wnz|Chinese (Wenzhounese)
925|NGS|pca|Ngiva (Santa Inés Ahuatempan)
926|URP|upv|Uripiv
927|CHH|hak|客家話（台灣）
928|HPI|hop|Hopi
929|MBA|mfq|Muaba
930|NGP|pcm|Nigerian Pidgin
931|OBL|ann|Obolo
932|SYT|xsy|Saisiyat
933|SDQ|trv-x-sdq|Seediq
934|TSO|tsu|Tsou
935|KSH|csb|kaszëbsczi
936|SSN|szl|cieszyński
937|TYC|tly-x-tyc|Talysh (Cyrillic)
938|MKL|mkj|Mokilese
939|KTI|eko|Koti
940|MHM|xmc|Makhuwa-Marrevone
941|MHS|vmk|Makhuwa-Shirima
942|MRJ|vmr|Marenje
943|SIR|nod|กำเมือง
944|SIS|sou|ไทย (ใต้)
945|SIG|soa|Thai Song
946|YN|yno|Yong
947|RMT|rml|romani (Polska Roma)
948|FJS|sgn-FJ|Vosa Vagalu vakaViti
949|PLK|plu|Palikúr
950|MLS|mdl|Lingwa tas-Sinjali Maltija
951|KPN|pww|โผล่ง
952|KHM|kjg|Khmu
953|AJG|ajg|Aja
954|AWA|kwi|Awapit
955|CGI|kog|Cogui
956|CRE|icr|Islander Creole English
957|EMC|cmi|ẽbẽra beɗea chamí
958|EMP|emp|Emberá dóbida
959|FBN|fr-BJ|Français (Bénin)
960|GBM|gum|Namtrik
961|GG|gog|Cigogo
962|GNA||Guanano
963|HH|heh|Hehe
964|INB|inb|Inga
965|KBV|kea|Kabuverdianu
966|MNS|sgn-PG|Melanesian Sign Language
967|NDL|ndh|Ichindali
968|NFR||Nafaanra
969|PCM|wes|Pidgin for Cameroon
970|SYB|syl-x-syb|Sylheti (Roman)
971|TUO|tuo|Tucano
972|CHF|cdo|Chinese (Fuzhounese)
973|CHD|nan-x-chd|潮州
974|HMN|hnj|Moob Ntsuab
975|KMB|xbr|Kambera (Sumba Timur)
976|KLE|khy|Lokele
977|KUY|kdt|Kuy
978|LGO|log|Logoti
979|MHL|mai|मैथिली
980|MGB|mdj|Némangbetu
981|PHN|arn-x-PHN|chedungun (pewenche)
982|SRG|sgd|Surigaonon
983|XSW|gsw|Schweizerdeutsch
984|TBW|tap|Taabwa
985|TJU|tg-UZ|тоҷикӣ (Самарқанд)
986|TLR|ta-x-tlr|Thamil (Rōman)
987|WJW|wew|Wejewa (Sumba Barat)
988|HWU|hvn|Sabu
989|KNM|kun|Kunama
990|USL|ugn|Ugandan Sign Language
991|AEY|arz|العربية (اللهجة المصرية)
992|TKL|tsm|Türk İşaret Dili
993|KRB|hy-x-krb|Հայերեն  (արևելյան բարբառ)
994|TTR|ttt-x-ttr|Tat (Roman)
995|TTC|ttt-x-ttc|Tat (Cyrillic)
996|CGM|tso-MZ|Changana (Mozambique)
997|FGN|fan|Fang
998|CMT|hlt|Chin (Matu)
999|MTC|gcf-x-mtc|Kréyol Matinik
1000|EBR|ebr|Ebrié
1001|RME|rmn-x-rme|Romane (Srbija)
1002|KRM|pye|Krumen (Pye)
1003|GBN|ggu|Gban
1004|TIS||Tiwa (Southern)
1005|LCE|jam-x-lce|Limón Creole
1006|SCN||Sicilian
1007|HRV|bgc|Haryanvi
1008|CHK|cmn-x-chk|Chinese (Yunnanese)
1009|CHG|wuu-x-chg|Chinese (Shanghainese)
1010|SVL|sva-x-svl|ჩუბე ლუშვანუ
1011|CGS|sgn-CD|Langue des signes congolaise
1012|AYI|any-CI|Anyin (Indenie)
1013|GHM|bbj|Bandjoun-Baham
1014|FFE|fmp|Bafang
1015|BBA||Bimoba
1016|SSA|st-ZA|Sesotho (South Africa)
1017|NGE||Ngemba
1018|SIH|pht|ภูไท
1019|SIK|th-x-sik|Thai (Korat)
1020|SHD|sat-Deva|Santhali (Devanagari)
1021|SHR|sat|Santhali (Roman)
1022|TBT|bo|Tibetan
1023|NMB|nnh|Ngiemboon
1024|RMK|rmy-x-RMK|хомани (котлярско, Хусыя)
1025|RMV|rmy-x-RMV|романи (влахитско, Россия)
1026|BDG|bfq|படகா
1027|TSM|cas|Tsimané
1028|IGN|ign|Ignaciano
1029|GRY|gyr|Guarayu
1030|CHQ|cax|Chiquitano
1031|BRW|bwg|Barwe
1032|RMX|rmo|Romanes (Sinti)
1033|TTB|tet|Tetun Belu
1034|PMO|pmf|Pamona
1035|KEI|kei|Kei
1036|TII|txq|Rote Tii
1037|NNS|nsi|Nigerian Sign Language
1038|SHS|shs|Shuswap
1039|QCC|qxr|quichua (cañar)
1040|QCS|qu-x-qxl|quichua (salasaca)
1041|NML|nla|Babadjou
1042|KWS|nmg|Kwasio
1043|ESL|eth|የኢትዮጵያ ምልክት ቋንቋ
1044|NDD||Nda'nda'
1045|TKN|zuh|Tokano
1046|TWL|tbo|Tawala
1047|URI|uvh|Uri
1048|WDU|wed|Wedau
1049|KDA|kdn|Kunda
1050|KNG|igm|Kanggape
1051|MIA|sks|Maia
1052|MNG|mbh|Mangseng
1053|NKI|nak|Nakanai
1054|SUU|swp|Suau
1055|BKN|bzf|Boikin
1056|BWD|bwd|Bwaidoka
1057|ALK|gah|Alekano
1058|MNC|cmo|Bunong
1059|JVN|jav|Jawa Timur
1060|MNK|mnk|Mandinka
1061|MSK|mus|Muskogee
1062|ZZN|kiu|Zazaki (Northern)
1063|TLS|ta-x-tls|Tamil (Spoken)
1064|ARS|aen|Հայերեն ժեստերի լեզու
1065|RMU|rmy-UA|Romany (Ukraine)
1066|HKI|hak-ID|Cina Khek (Indonesia)
1067|MPG|mgg|Mpumpong
1068|ITW|itv|Itawit
1069|WAN|wan|Wan
1070|ABR|abr|Abron
1071|CHC|yue-Hant|中文繁體（廣東話）
1072|CNS|yue-Hans|中文简体（广东话）
1073|LMB|lai|Chilambya
1074|BFI|ksf|bafia (rikpag)
1075|BTN|bnm|Batanga
1076|ETN|eto|Iton
1077|EWN|ewo|Ewondo
1078|MKA|mcp|Makaa
1079|BBE|bvb|Bube
1080|MYN|mye|Myene
1081|NJB|nzb|Njebi
1082|PUN|puu|Punu
1083|TWA||Tewa
1084|JML|jls|Jamaican Sign Language
1085|TRF|rif|Tarifit
1086|PPS|pos|Popoluca (Sayula)
1087|CHE||Chinese (Cantonese)
1088|NNT|yrk|ненэцяʼ
1089|SHH||Shoshoni
1090|HMS|hyw-x-hms|һамшенерен (кирилица)
1091|APH||Apache
1092|BFS||Bai (Southern)
1093|CSN|cmn-x-csn|Chinese (Sichuanese)
1094|DYT|xdy|Dayak Tomun
1095|BNJ|bjn|Banjar
1096|BKK|bkh|Bakoko
1097|TNN|tvu|Banen
1098|AWN|azo|Awing
1099|HMA|hyw-x-hma|համշեներեն (հայերեն)
1100|LBM|lmp|Limbum
1101|BBL||Bebele
1102|MNT|cnr|crnogorski
1103|UTE||Ute
1104|JJU|jje|Jejueo
1105|RMH|rmy-CL|Romany (Chile)
1106|MGK|xmg|Mengaka
1107|NGO|jgo|Ngomba
1108|YBS|yas|Yambassa
1109|GNU||Gounou
1110|IUR|iu-Latn|Inuktitut (Roman)
1111|MTN|mgv|Kimatengo
1112|FCA|fr-ca|Français (Canada)
1113|MBO|mbo|Mbo
1114|NNF|yrk-x-nnf|нешаӈ
1115|MRH|mrj|кырык мары
1116|KRA|kpy|Koryak
1117|GLE|kl-x-gle|Greenlandic (East)
1118|NYG||Nyengo
1119|MTA|mgo|Meta'
1120|TZL|tza|Lugha ya Alama ya Tanzania
1121|OMB|mbm|Ombamba
1122|KGG|kgp|Kaingang
1123|NGU|yrl|Nheengatu
1124|STM|mav|Saterê-Mauê
1125|WPH|wap|Wapishana
1126|MNM|xmm|Manado Malay
1127|NVC|cag|nivaĉle
1128|MDH|nan-x-mdh|Hokkien Medan
1129|KBE||Kombe
1130|KOC|ko-cn|Korean (China)
1131|CRW|cro|Crow
1132|PGW|wes-x-pgw|Pidgin (West Africa)
1133|RMF|rmo-FR|Romany (France)
1134|BRM|bom|Berom
1135|BUR|bwr|Bura
1136|EBA|igb|Ebira
1137|EGG||Eggon
1138|EJH|etu|Ejagham
1139|FLN|fuv|Fulfulde (Nigerian)
1140|IKW||Ikwere
1141|KMW|hig|Kamwe
1142|KNC||Kanuri (Central)
1143|KKR||Karekare
1144|MBM||Mbembe
1145|YLA|yba|Yala
1146|OBG|nl-be|Dutch (Belgium)
1147|TRW|tac|tarahumara occidental
1148|LMS|lns|Lamnso'
1149|ABJ||Abidji
1150|AUR||Abure
1151|ADK||Adioukrou
1152|KLB||Kulango (Bondoukou)
1153|LBI||Lobi
1154|RWS|sgn-RW|Ururimi rw'amarenga yo mu Rwanda
1155|SMS|sgn-WS|Samoan Sign Language
1156|CGG|cgg|Orukiga
1157|HVU|hav|Ekihavu
1158|DKS||Dayak Siang
1159|MNI|mns|маньси
1160|DND|ddn|Dendi
1161|SND||Senoufo (Djimini)
1162|CTI|crt|chorote (iyojwa'ja)
1163|ARQ|acm|العربية (اللهجة‏ ‏العراقية)‏
1164|AJD|ajp|العربية (اللهجة‏ ‏الاردنية)‏
1165|ASR|apc-SY|العربية (اللهجة‏ ‏السورية)‏
1166|GNB|guw-bj|Gun (Benin)
1167|CST|cok|Cora (Santa Teresa)
1168|TWD|nan-x-twd|Teochew (Indonesia)
1169|MTS|lsy|Mauritian Sign Language
1170|LTN|gsw-x-ltn|Alsatian
1171|CQC|cak-x-cqc|Kaqchikel (Chimaltenango)
1172|CQE|cak-x-cqe|Cakchiquel (Eastern)
1173|CQS|cak-x-cqs|Cakchiquel (Santa María de Jesús)
1174|DGI||Dogrib
1175|CRT||Cree Southern East
1176|SWS|sgn-sz|Swazi Sign Language
1177|WSL|sgn-bw|Botswana Sign Language
1178|BLB|bib|Bɩsa
1179|OSC|os-x-osc|Ossetian (Chsan)
1180|OSK|os-x-osk|Ossetian (Kudar)
1181|MWN|wmw|Mwani
1182|MKM|mhm|Makhuwa-Moniga
1183|PHM|phm|Chiphimbi
1184|TKW|tke|Takwane
1185|KKL|kzn|Kokola
1186|TWR|twl|Tawara
1187|RMM|rmy-x-rmm|цыганский (влашский, Молдова)
1188|MXE|mix|Mixtec (Mixtepec)
1189|BMN|bax|Shü Pamom
1190|DTM|tbz|Ditammari
1191|WMM|wwa|Waama
1192|CMS|kbh|Camsá
1193|KRG|coe|Koreguaje
1194|CBE|cub|Cubeo
1195|GBR|guo|Jiw
1196|TNC|tuf|Tunebo (Central)
1197|MLY|mbp|Malayo
1198|HTM|hto|Huitoto (Minica)
1199|ARR|alu|'Are'are
1200|BGG|bvd|Baeggu
1201|BLL|bvc|Baelelea
1202|LNG|lgr|Lengo
1203|DKE|nke|Duke
1204|FTK|far|Fataleka
1205|GLA|nlg|Gela
1206|GLL|gmb|Gula'alaa
1207|RNB|mnv|Renell-Bellona
1208|GHN|ghn|Ghanongga
1209|KUH|agw|Kahua
1210|WLA|lgl|Wala
1211|LAU|llu|Lau
1212|ONJ|ojv|Ontong Java
1213|NLG|nlz|Nalögo
1214|TKP|tkp|Tikopia
1215|VRS|vrs|Varisi
1216|MIR|mni-Latn|Manipuri (Roman)
1217|CTW|cho|Choctaw
1218|RNN|ro-x-rnn|rumunski (vlaški)
1219|LWC|lia|Limba (West-Central)
1220|KNO|kno|Kono
1221|LGD|lnu|Longuda
1222|RNC|rmn-x-rnc|Romany (Crimea)
1223|CMK|cfg|Como Karim
1224|PTN|pao|Paiute (Northern)
1225|NMT|not|Nomatsigenga
1226|HWI|cbt|Shawi
1227|WMP|hub|Wampís
1228|QUM|quf|quechua (lambayeque)
1229|QUC|qvc|Quechua (Cajamarca)
1230|QUS|qvs|Quechua (San Martín)
1231|DTS|dts|Dɔgɔn (Tɔrɔ Sɔ)
1232|MKY|knf|Mankanya
1233|PPL|pbo|Oium
1234|RMI||Romany (Italy)
1235|ZPA|zpo|Zapotec (Amatlán)
1236|ZPS|zpr|Zapotec (Santiago Xanica)
1237|BNW|bwi|Baniwa
1238|NSM|nse-mz|Chinsenga (Mozambique)
1239|PAO|blk|Pa'o
1240|TEM|kdh|Kotokoli
1241|RVC|rmy-x-rvc|Romany (Moldova) Cyrillic
1242|NHW|azn|Nahuatl (Western Durango)
1243|TKM|tur-x-tkm|ахыска
1244|RVK|rmy-x-rvk|Romany (Lovari, Chokeshi)
1245|CPL|cbi|cha'palaa
1246|HWP|hwc|Hawai’i Pidgin
1247|KHW|cbs|Kashinawa
1248|KPO|txu|Kayapó
1249|MSS|mcf|Matses
1250|BHJ|bho|भोजपुरी
1251|MXI|mir|Mixe (Isthmus)
1252|MXH|mxp|Mixe (Tlahuitoltepec)
1253|QIX|qug-x-qix|quichua (cotopaxi)
1254|ACS|cld|Assyro-Chaldean (Silopi)
1255|NMK|nmk|Namakura
1256|ALG|aln|Albanian (Gheg)
1257|CDG|arn-x-cdg|Chedungun (Coast)
1258|STN|cri|Santome
1259|FNB|wyy-x-fnb|Ba
1260|FNR|fij-x-fnr|Ra
1261|HFJ|hif|Hindi (Fiji)
1262|KDV|fij-x-kdv|Kadavu
1263|LNN|llx|Lauan
1264|MCT|fij-x-mct|Macuata
1265|NDI|fij-x-ndi|Nadi
1266|NDR|wyy-x-ndr|Nadroga
1267|NNR|bwb|Namosi-Naitasiri-Serua
1268|BRS|sgn-BI|Langue Des Signes Burundaise
1269|CSR|crj-Latn|Cree Southern East (Roman)
1270|CSS|crj-Cans|Cree Southern East (Syllabics)
1271|AYR||Ayoreo
1272|RRL|rmn-x-rrl|Romany (Arli)
1273|RCK|rmy-x-rck|Romany (Meçkar)
1274|KDW||Kadiwéu
1275|KMR||Kanamarí
1276|KLN||Kulina
1277|MRU||Marúbo
1278|MTI||Matís
1279|RSC|rue|Rusyn (Carpathian)
1280|HSD|hve|Huave (San Dionisio del Mar)
1281|UZH|uzn-x-uzh|ўзбекча (хоразм шеваси)
1282|THS|tcu|Tarahumara (Southeastern)
1283|KVM|olu|Kuvale (Mucubal)
1284|SGO|nsx|Songo
1285|MKQ|mic|Mi'kmaq
1286|LBS|sgn-LB|Lebanese Sign Language
1287|AHW|acu|achuar-shiwiar
1288|TPH||Tepehua (Huehuetla)
1289|TPP||Tepehua (Pisaflores)
1290|KAA|kgk|Kaiwá
1291|GIM|gun|Guaraní (Mbyá)
1292|TPT||Tepehuan (Northern)
1293|TPS||Tepehuan (Southwestern)
1294|BNS|bps|Blaan (Sarangani)
1295|CNN||Cheyenne
1296|KHC|mvf|Mongolian (Traditional)
1297|NDN|snd-x-ndn|Sindhi (Indonesia)
1298|YNX||Yanomami (Xamatari)
1299|GCE|gyn|Guyanese Creole English
1300|OCR||Cree Omushkego
1301|CYP||Cree Plains
1302|YCW||Cree West Swampy
1303|WCR||Cree Woods
1304|IUI||Inuktitut
1305|NOJ||Northern Ojibwe
1306|SSK|sas|Sasak
1307|CLC||Chontal (Tabasco, Central)
1308|CLE||Chontal (Tabasco, East)
1309|BHM|bho-MU|Bhojpuri (Mauritius)
1310|GDE|jw-gde|Gedeufa
1311|MLM||Malimba
1312|TRC||Trinidadian Creole
1313|RNG||Rohingya
1314|BJN||Bajan
1315|VCR||Vincentian Creole
1316|ANM|anm|Anal
1317|AWD|awa|Awadhi
1318|CGD|hne-Deva|छत्तीसगढ़ी (देवनागरी)
1319|CGR|hne-Latn|Chhattisgarhi (Roman)
1320|DGO|dgo|Dogri
1321|DZR|dzo-Latn|Dzongkha (Roman)
1322|DZ|dzo-Tibt|Dzongkha (Tibetan)
1323|GRW|gbm|गढ़वाली
1324|KCC|kfr|Kutchi
1325|KGH|xnr|Kangri (Hamirpuri)
1326|NGA|njo|Naga (Ao)
1327|NGR|nbu|Naga (Rongmei)
1328|NGD|nag|Nagamese
1329|NYB|njz-Beng|Nyishi (Bengali)
1330|NYR|njz-Latn|Nyishi (Roman)
1331|PNR|pbv|Pnar
1332|SDD|sck-Deva|सादरी (देवनागरी)
1333|SDO|sck-Orya|Sadri (Odia)
1334|TLU|tcy|Tulu
1335|CGH||Chhattisgarhi
1336|DZH||Dzongkha
1337|NYI||Nyishi
1338|SDR||Sadri
1339|NDW|ndc-x-ndw|Ndau (Western)
1340|RNK|ro-x-rnk|rumunski (vlaški, Bačka)
1341|PMT||Pame (North)
1342|GJJ||Guajajara
1343|HXK|hix|Hixkaryána
1344|MPN|pmy|Malay (Papuan)
1345|NHL||Nahuatl (Tetelcingo)
1346|ACD|fr-x-acd|Acadian
1347|FW|fwa|Fwâi
1348|NLN|nee|Nêlêmwa-Nixumwak
1349|TFM||Totonac (Filomeno Mata-Coahuitlán)
1350|NDV|sd-Deva|Sindhi (Devanagari)
1351|DGN|dng|Dungan
1352|SGL|sls|Singapore Sign Language
1353|QCQ||Quichua (Quisapincha)
1354|MTK||Mortlockese
1355|KBL|blv|Kibala
1356|MBN|mxg|Mbangala
1357|KLP||Kuikúro-Kalapálo
1358|HDY|hdy|Hadiyya
1359|BSA|mot|Barí (South America)
1360|ENW|pbh|E’ñapa Woromaipu
1361|MQR|mch|Ye'kuana
1362|BNM|bjo|Banda (Mid-Southern)
1363|MNJ|mzv|Mandja
1364|YKM|yky|Yakoma
1365|TSF||Tsafiki
1366|CBC||Cabécar (Chirripó)
1367|NYL|yly|Nyelâyu
1368|GGS|sgn-GE|Georgian Sign Language
1369|WRN||Waorani
1370|ACC|acr-x-acc|Achi (Cubulco)
1371|ACR|acr-x-acr|Achi (Rabinal)
1372|OSR|nl-SR|Dutch (Suriname)
1373|ENG|en-NG|English (Nigeria)
1374|OKW||Okinawan
1375|ASN|apd|Arabic (Sudanese)
1376|YSL||Egyptian Sign Language
1377|TMM|pt-MZ|Portuguese (Mozambique)
1378|TME|taj|Tamang (Eastern)
1379|TMW|tdj|Tamang (Western)
1380|HRM|hi-Latn|Hindi (Roman)
1381|PJR|pa-Latn|Punjabi (Roman)
1382|TTS|lst|Trinidad and Tobago Sign Language
1383|TNG|pt-AO|Portuguese (Angola)
1384|GBG|gbr|Gbagyi
1385|LKA|yaz|Lokaa
1386|RBH|rmn-x-rbh|Romany (Bosnia and Herzegovina)
1387|CYO|cyo|Cuyunon
1388|KLG|kak|Kalanguya
1389|MNB|mbs|Manobo (Sarangani)
1390|KBB|kn-x-kbb|Kannada (Baraha Bhaashe)
1391|CML|sgn-CM|Cameroon Sign Language
1392|KBK|trp|Kokborok
1393|MRW|rwr|Marwari
1394|NCW|ncb|Nancowry
1395|GRM|gu-Latn|Gujarati (Roman)
1396|BCM|bcy|Bacama
1397|GRB|grb|Grebo
1398|KUI|uki|Kui
1399|MDL|mjl|Mandeali
1400|MWR|mtr|Mewari
1401|MNR|unr|Mundari
1402|NGG|njm|Naga (Angami)
1403|NLM|njn|Naga (Liangmai)
1404|BHL|lel|Bashilele
1405|KHB|hem|Kihemba
1406|TLB|tlj|Talinga-Bwisi
1407|PNT|apt|Apatani
1408|GLN|adl|Gallong
1409|KHL|hin-x-khl|Khari Boli
1410|KRH|kru|Kurukh
1411|LMD|lmn|Lambadi
1412|ODN|ory-x-odn|Sundargadi
1413|NLS|nsm|Naga (Sumi)
1414|BKY|bky|Bokyi
1415|MDO|cwb|Maindo
1416|SLP|sgn-x-slp|Palestinian Sign Language
1417|KFL|flr|Kifulero
1418|MAF|maf|Mafa
1419|ERS|sgn-ER|Eritrean Sign Language
1420|CHX|nan-x-chx|Chinese (Hainanese)
1421|MMU|mdd|Mbum
1422|SWK|swc-x-swk|Swahili (Katanga)`;

export interface Lang { id: number; code: string; tag: string; name: string }
let map: { [id: number]: Lang } | null = null;
export function languages(): { [id: number]: Lang } {
  if (!map) {
    map = {};
    for (const l of RAW.split('\n')) { const [id, code, tag, name] = l.split('|'); map[+id] = { id: +id, code, tag, name }; }
  }
  return map;
}
