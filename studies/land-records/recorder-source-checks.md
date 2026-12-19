# Recorder discovery by jurisdiction

Checked December 8, 2026. This is publisher and route metadata, not a count of searched records or property holdings.

## Massachusetts

The [Secretary of the Commonwealth's town locator](https://www.sec.state.ma.us/divisions/registry-of-deeds/locate-by-town.htm) assigns municipalities to offices. The [office directory](https://www.sec.state.ma.us/divisions/registry-of-deeds/district-offices.htm) supplies office links. Use the [MassGIS registry district edition](https://www.mass.gov/info-details/massgis-data-registries-of-deeds-districts) for geometry and stable district codes: MassGIS builds these districts from municipal boundaries using `REGDIST`. There are 21 recorder districts; that is not a count of tested deed portals.

| Municipality | Recorder office in state locator | Why check by municipality |
| --- | --- | --- |
| Orange | Franklin | The state layer explicitly records the January 2019 transfer from the Worcester district. Do not extrapolate current routing to the location of older books. |
| Worcester | Worcester | A county name alone does not select the recorder district. |
| Fitchburg | Worcester North | The two Worcester offices are separate search targets. |
| Cambridge | Middlesex South | Middlesex has separate recorder offices. |
| Chelmsford | Middlesex North | Same county label does not imply the same index. |
| Raynham | Bristol North | Bristol has separate recorder offices. |
| Fall River | Bristol Fall River | The office is not interchangeable with Bristol North or South. |
| New Bedford | Bristol South | Query separately from the other Bristol offices. |

Statewide guidance describes [online Recorded and Registered Land searches](https://www.mass.gov/news/finding-your-property-records). This pass verified the state directory and structural routing only, not each office's search, oldest documents, paid copy rules, or supported bulk access. Retain per-office date coverage and access evidence before promoting any route to an adapter. Do not merge assessment geometry into deed coverage.

## Orleans County, New York (FIPS 36073)

The [county clerk](https://www.orleanscountyny.gov/government/county_clerk/index.php) identifies itself as the recording office for the entire county, including deeds, mortgages, and maps. Its navigation lists both [Online Land Records](https://www.nylandrecords.com/nylr/NylrApp/index.jsp) and a separate [Online Records](https://orleanscountyny-web.tylerhost.net/web/) portal.

- New York Land Records: public landing page and county chooser observed. A rendered Orleans result, indexed date span, document availability, fees and reuse terms were not verified.
- Tyler: county-listed route, not confirmed through this check. Do not infer it is a drop-in replacement or copy date coverage from the other portal.
- Both are manual discovery routes for now. No supported programmatic contract or anonymous bulk download was established. No family-name queries, copy requests or payments were made.

Keep source jurisdiction, county geography, index availability and accessible images as separate fields. The county-wide role is confirmed; online document coverage is not.

### Historical archives (separate from current portals)

The [New York State Archives real-property guide](https://www.archives.nysed.gov/research/res_tools_real_property_pathfinder) identifies county clerks as deed custodians and describes digitized older county deeds and mortgages. [FamilySearch’s statewide land-record collection](https://www.familysearch.org/en/search/collection/2078654) and its [Orleans County browse waypoint](https://www.familysearch.org/en/search/image/index?cc=2078654&owc=M7HG-R6J%3A358135301%3Fcc%3D2078654) provide a historical discovery route separate from the county’s current portals. The [Orleans deed catalog locator](https://www.familysearch.org/search/catalog/235186) is a lead; individual volume holdings, access and returned images were not verified. Record verified index and corresponding deed identifiers together before marking a volume usable.

The Library of Congress [1859 map of Niagara and Orleans counties](https://www.loc.gov/item/2013593264/) can help locate historical places. A map label is not proof of a transfer or of current title.

## Hawaii: one statewide recorder

Checked December 9, 2026. The [Hawaii Bureau of Conveyances](https://dlnr.hawaii.gov/boc/) maintains one statewide recording system with separate Regular System and Land Court indexes. Map all five [Census BAS26 county codes](https://tigerweb.geo.census.gov/tigerwebmain/Files/acs26/tigerweb_acs26_county_2026_bas26_hi.html) to that same state custodian, not to five county recorder portals: Hawaii (15001), Honolulu (15003), Kalawao (15005), Kauai (15007), and Maui (15009). Verify the recording system separately for each document.

| Recording period | Official route | Access and verification |
| --- | --- | --- |
| 1976 to present (publisher-described) | [Bureau of Conveyances Online Services](https://dlnr.hawaii.gov/boc/online-services/) | Account required even for free searching; document previews are watermarked and copies are paid. The agency describes searching by grantor, grantee, or document number. Actual search results, completeness at either date boundary, and reuse terms were not verified. |
| Before 1976 | [Public Reference Room and copy guidance](https://dlnr.hawaii.gov/boc/general-public/) | In-person research or written copy request with fees; bring the book/page locator when known. Earliest searchable volume and per-index coverage were not verified. |

This is one verified custodian route across five geographic rows, not five tested portals or five complete indexes. No anonymous API or bulk download was verified. Manual only; no account, payment, person search, or adapter test was performed. Do not substitute county assessment or GIS records for recorded conveyances.

### Pre-statehood Māhele records (separate archival route)

The [Hawaiʻi State Archives Land Commission Awards index](https://digitalarchives.hawaii.gov/item/ark:70111/52wl) is an open finding aid, reference **HSA05.2.3.3-001** (ARK **70111/52wl**). The catalog exposes PDF and text download links. This confirms access to the catalog and the listed formats; the files themselves were not imported or tested.

The [University of Hawaiʻi at Mānoa retrieval guide](https://guides.library.manoa.hawaii.edu/c.php?g=1100889&p=8028147) distinguishes four records: the register, testimony, the award if granted, and the royal patent if obtained. Record the award number, original record type, and archive or volume/page locator separately. A catalog hit or testimony is not an award, and absence from the Kīpuka map is not proof no record exists. The university's [Papakilo scan guide](https://guides.library.manoa.hawaii.edu/c.php?g=1100889&p=8042446) documents lookup by award number; the retrieval guide also identifies microfilm as a fallback.

This route documents historical claims and awards. It does not establish modern parcel coverage or current title, and is not a second statewide recorder. No award lookup, family match, source download, or automated adapter was performed in this pass.

## Alaska: 34 recording districts, two offices

Checked December 10, 2026. The [Alaska DNR Recorder's Office](https://dnr.alaska.gov/ssd/recoff/) administers 34 recording districts served by two offices. Use the state's [district and office directory](https://dnr.alaska.gov/ssd/recoff/distlist) and [community directory](https://dnr.alaska.gov/ssd/recoff/info/districts) to choose the recording jurisdiction. Census boroughs and census areas are distinct from recording districts. No Census-to-district spatial join has been made.

| Purpose | Official source | Coverage and limits |
| --- | --- | --- |
| Geographic routing | [District map](https://dnr.alaska.gov/ssd/recoff/findyourdistrict) and [DNR polygon layer](https://arcgis.dnr.alaska.gov/arcgis/rest/services/OpenData/Administrative_RecordingDistricts/MapServer/0) | Published map and layer metadata verified. The layer describes district boundaries, not parcels, deeds, or title. Feature download and county-equivalent intersections were not verified. |
| Statewide computerized index | [Recorder search menu](https://dnr.alaska.gov/ssd/recoff/) and [index terminology](https://dnr.alaska.gov/ssd/recoff/Terminology) | The agency describes grantor/grantee, date, document number, and book/page lookups by district or statewide. Pre-July 1996 legal-description indexing is a courtesy index. A date cutoff for the earliest statewide grantor/grantee coverage was not established. |
| Historical book indexes | [Historic Book Search](https://dnr.alaska.gov/ssd/recoff/Search/HistBookMenu) | District selector and publisher notice verified; historic images are added as digitization proceeds. No district-specific volume coverage or document retrieval was tested. |

One statewide custodian and 34 documented district routes, not 34 tested portals. Use manual lookup pending a documented deed API or bulk interface. Do not treat UCC filings, cadastral maps, or recorder index entries as proof of current title. No personal queries, document downloads, copy orders, or fees in this pass.

## Maryland: 24 recording jurisdictions, one access portal

Checked December 11, 2026. The [Maryland Courts land-record guide](https://www.mdcourts.gov/legalhelp/landrecords) confirms that each of the 23 counties and the independent city of Baltimore has a Land Records Department in its Circuit Court Clerk's Office. [Maryland Land Records](https://landrec.msa.maryland.gov/Help/FAQ.aspx) publishes their verified land-record books and associated indexes through one State Archives portal. This is 24 documented jurisdiction routes through one portal, not 24 tested indexes or a guarantee of complete records.

| Purpose | Official route | Coverage and limits |
| --- | --- | --- |
| Current county routing | [Census BAS26 Maryland county equivalents](https://tigerweb.geo.census.gov/tigerwebmain/Files/acs26/tigerweb_acs26_county_2026_bas26_md.html) and [Maryland Courts directory](https://www.mdcourts.gov/courtsdirectory) | Choose the specific county or Baltimore City clerk. Baltimore County is GEOID 24005 and Baltimore City is 24510; do not merge them. |
| Deed and mortgage indexes/images | [Maryland Land Records access guide](https://guide.msa.maryland.gov/pages/viewer.aspx?page=deeds) and [search help](https://landrec.msa.maryland.gov/Help/UsingMDLandRec.aspx) | Free account and multi-factor authentication required. The State Archives describes coverage back to each jurisdiction's earliest surviving books; electronic index start dates and verification cutoffs vary. Older material can rely on book/page or scanned indexes. No account, record search, export, or supported anonymous bulk API was verified in this pass. Manual only. |
| Earlier Baltimore sources | [County and Baltimore City Land Records](https://guide.msa.maryland.gov/pages/viewer.aspx?page=landrecords) | For Baltimore before 1851, the archives directs users to the Baltimore County general index. For later city research, historical block books are a separate aid, as are modern electronic and scanned indexes described by the portal. Do not apply today's boundaries or coverage to all dates. |
| Separate record series | [State Archives plat guide](https://guide.msa.maryland.gov/pages/viewer.aspx?page=plats-records) and [land-records guide](https://guide.msa.maryland.gov/pages/viewer.aspx?page=landrecords) | Plats and colonial patents have distinct retrieval paths; neither is a complete modern deed record. Tax assessments are also outside the deed service. |

Record jurisdiction, date of the instrument, whether it is in an electronic or scanned index, and the exact book/page or instrument ID. Distinguish grantors, grantees, and other roles. Historical index evidence is not a determination of current title. No personal names, addresses, deeds, login attempts or account changes are included here.

## New Jersey: county clerks and separate registers

Checked December 14, 2026. New Jersey's [county directory](https://www.nj.gov/nj/gov/county/counties.shtml) and the State Commission of Investigation's [deed-recording contact directory](https://www.nj.gov/sci/documents/New%20Jersey%20Deed%20Fraud%20Contact%20Directory.pdf) provide county-custodian routing. The latter states coverage of 21 counties and 564 municipalities. Start with the property's municipality, identify its county in that directory, then select the county recording officer. A municipal entry is not a deed portal. [State law](https://lis.njleg.state.nj.us/nxt/gateway.dll/statutes/1/44283/44801) identifies the county recording officer as responsible for recording eligible instruments. Do not treat tax lookup, property alerts, or online recording submissions as document access.

| County | Custodian and route | Publisher-stated scope and observed limits |
| --- | --- | --- |
| Bergen | County Clerk, [land-record public search](https://bclrs.co.bergen.nj.us/landrecords/) | Landing page describes public deeds and mortgages recorded from January 1, 1970 onward. The search interface was visible; no index result, image, date boundary, copy fee or completeness verified. Earlier books need a separate check. |
| Essex | Register of Deeds and Mortgages, separate from the County Clerk; [official PRESS route](https://press.essexregister.com/ProdPRESS/index.aspx) | State directory identifies the separate custodian. The public search landing listing was visible in search, but direct page inspection was unavailable in this pass. No date range, login requirement, image access or copy fee established. |
| Monmouth | County Clerk, [Open Public Records Search](https://oprs.co.monmouth.nj.us/Oprs/clerk/clerkhome.aspx) | Public form advertises deeds from January 1, 1970 and mortgages from January 1, 1976. The same page gives a generic October 1, 1996 date note and a 90-day limit on date-range searches; actual form-specific cutoffs remain untested. The publisher explicitly distinguishes it from an official title search. |

For historical work, the [New Jersey State Archives land-record collections](https://www.nj.gov/state/archives/search-genealogical-collections.shtml#land) describe early land-record indexes and microfilm of county deeds through the pre-1900 period, with originals retained by counties. The [Historic Preservation Office house-history guide](https://dep.nj.gov/hpo/topics/beginner/research-house-history/) identifies grantor/grantee books and separate colonial recordings. Start with the county and the date of the instrument and retain the book/page and record type. An archival index entry, tax assessment or historical map is not proof of a conveyance or of current title.

This pass verified statewide directory scope and checked three county routes at different access depths. The other 18 portal routes, reuse terms, any supported bulk interface, and direct image retrieval remain unverified. Manual research only; no person, address or deed queries, login, account actions, downloads, or orders.

## Maine: 16 counties, 17 current recording jurisdictions

Checked December 15, 2026. The [Maine Revenue Services registry directory](https://www.maine.gov/revenue/taxes/property-tax/transfer-tax/county-registries-of-deeds) and [Maine Registers of Deeds Association directory](https://www.maineregistryofdeeds.com/) route the state’s 16 counties to 17 recorder jurisdictions. Route Androscoggin, Cumberland, Franklin, Hancock, Kennebec, Knox, Lincoln, Oxford, Penobscot, Piscataquis, Sagadahoc, Somerset, Waldo, Washington and York to their single current registry. Route Aroostook to North or South. The shared statewide page is a directory linking separate search systems, not one searchable statewide deed index.

| Purpose | Publisher route | Coverage and limits |
| --- | --- | --- |
| Aroostook North and South | [33 M.R.S. §701](https://legislature.maine.gov/statutes/33/title33sec701.html); [North](https://www.searchiqs.com/mearn/); [South](https://www.searchiqs.com/mears/) | Choose the recorder by land location and the statutory township/range boundary; the northern office is in Fort Kent. Both district-specific landing pages were reached. The public HTML exposed account options; no guest search or district-specific image span was verified. Do not route by mailing city alone. |
| Oxford historical East/West | [County departments](https://www.oxfordcounty.org/departments); [P.L. 2017, ch. 330](https://legislature.maine.gov/legis/bills/bills_128th/chapters/PUBLIC330.asp); [current portal](https://www.searchiqs.com/meoxe/); [early-books guide](https://help.searchiqs.com/article/157-oxford-county-me) | One county register from January 2019, with the former Western district records retained separately. For historical research, keep the original East/West index and book series. The older state PDF lists an independent Western office; do not count it as a current registry. Historic volume coverage is guide-reported and edition-dependent, not tested. |
| Search and copy terms | [State land-division search guidance, p. 3](https://www11.maine.gov/dacf/lupc/application_forms/applications/BP_App_2024_Land_Division_Instructions.pdf#page=3); [33 M.R.S. §751](https://legislature.maine.gov/statutes/33/title33sec751.html) | The state describes free public searches, sometimes requiring registration. Standard electronic-copy allowances and fees are separate from search. Verify local access, image dates and terms at the chosen registry. This is not a bulk license or approval to incur fees. |

Manual route only: no documented public bulk interface or statewide deed API was verified. Preserve the exact recording district, record series, book and page or instrument number; tax maps and assessor records are separate discovery aids. No person searches, record images, downloads, logins, fees, or title assertions.

## Vermont: local clerks, with an unorganized-place exception

Checked December 16, 2026. Start with the legal municipality, not the mailing city or the county. The [Secretary of State's clerk directory](https://sos.vermont.gov/secretary-of-state-services/records-officer) identifies the municipal and county offices; the [county and municipality statute](https://legislature.vt.gov/statutes/fullchapter/24/001) supplies the geographic crosswalk. For ordinary conveyances, [27 V.S.A. § 341](https://legislature.vt.gov/statutes/section/27/005/00341) routes to the town clerk where the land lies. [§ 402](https://legislature.vt.gov/statutes/section/27/005/00402) allows an optional county copy in addition to the town record, while [§ 403](https://legislature.vt.gov/statutes/section/27/005/00403) assigns conveyances in unorganized towns, gores and grants to the county clerk. Do not infer a statewide or countywide primary index for organized municipalities.

| Jurisdiction or series | Publisher route | Stated scope and observed limits |
| --- | --- | --- |
| Burlington city, Chittenden County | [City clerk](https://www.burlingtonvt.gov/211/Land-Records) and [city-linked portal](https://i2j.uslandrecords.com/VT/Burlington/D/Default.aspx) | City only; South Burlington is separate. The portal advertises June 12, 1929 onward for recorded-land index/images and free watermarked viewing without registration; print/download is a separate paid action. Its name-search header displays an earlier 1910 certified start. Treat earlier index/image availability as untested. Maps and pre-2012 lien/UCC indexes are separate. |
| Rutland city, Rutland County | [City clerk recording page](https://www.rutlandcity.org/departments/clerks-office/land-records/) | City reports guest index search from October 1, 2001; images require a subscription. Older books are a clerk-vault route. The date boundary and images were not tested. |
| Rutland town, Rutland County | [Town clerk recording page](https://www.rutlandtown.com/town-departments/town-clerk-and-treasurer/) | Distinct office from Rutland city. Town says an account is required for its linked RECORDhub search. The public landing was reached, but dates, fees, index results and images were not tested. |
| Barnet town, Caledonia County | [Town clerk](https://barnetvt.org/departments/town-clerks-office/) | The town advertises online land records and vault research by appointment; coverage and image access were not verified. Barnet Village is not a substitute for the town-level route. |
| Essex County unorganized places | [County boundary statute](https://legislature.vt.gov/statutes/section/24/001/00006), [state clerk directory](https://sos.vermont.gov/secretary-of-state-services/records-officer), and § 403 above | Averill, Ferdinand, Lewis, Avery's Gore, Warren Gore and Warner's Grant are the relevant unorganized places listed for Essex. Start with the statutory county-clerk deed route, not the elections district or a vital-record directory. Specific historic book custody or online coverage was not verified. |
| Historical copies | [Vermont State Archives local-government records](https://sos.vermont.gov/vsara/research/local-government) | Clerks remain the first route; the state archives offer on-site self-service microfilm for some town volumes. Verify town, series and reel before counting coverage. |

This is a statewide routing rule with four municipal route checks and a documented county exception, not coverage of every clerk or deed. Use manual routes: no documented statewide bulk deed interface or reuse authorization was verified. No person, address or instrument search, image retrieval, login or order.

## Rhode Island: 39 local recording jurisdictions

Checked December 17–19, 2026. Route conveyances to the city or town where the land lies, not one of the state's five counties. [R.I. Gen. Laws § 34-11-1](https://webserver.rilegislature.gov/Statutes/TITLE34/34-11/34-11-1.htm) gives the local recordation rule, and [§ 34-13-5](https://webserver.rilegislature.gov/Statutes/TITLE34/34-13/34-13-5.htm) requires each clerk or recorder to maintain its own grantor/grantee index keyed to book and page. The [RI.gov route directory](https://www.ri.gov/towns/landtaxdata/) distinguishes land evidence from assessments, but is not a complete current portal census. Its Cranston and East Greenwich rows omit recorder links that their clerks publish; Providence publishes a different current recorder link and explicitly accepts e-recording. Use each clerk's current page to verify the route.

| Jurisdiction | Publisher route | Publisher-stated coverage and limits |
| --- | --- | --- |
| Providence city, Providence County | [Recorder of Deeds](https://www.providenceri.gov/recorder-of-deeds/) | City links a document database, offers on-site title research and provides a separate digital archive link. Date and image coverage were not verified. The assessor is not the recorder. |
| Cranston city, Providence County | [City Clerk](https://cranstonri.gov/departments/city-clerk-records-and-licenses/) | Separate from Providence. The clerk links online land-evidence search; index dates, image access and fees were not verified. |
| Burrillville town, Providence County | [Town Clerk land evidence](https://www.burrillvilleri.gov/486/Land-Evidence) | Town advertises searchable index and images from July 1966 onward and no-charge viewing. Downloads and printing are subject to separate subscription terms. |
| Newport city, Newport County | [Office of Land Evidence](https://www.newportri.gov/en-us/city-hall/departments/city-clerk/property-records) | City advertises recorded documents from January 1, 1910 onward, searchable by name, date or book/page, not street address. Assessor route is separate. |
| East Greenwich town, Kent County | [Town Clerk land evidence](https://www.eastgreenwichri.gov/186/Land-Evidence) | Town advertises index from 1962 and images from October 2004 (book 726), with login required for free watermarked viewing and paid unwatermarked copies. A dated recording outage notice was still displayed; service restoration was not independently verified. |
| Bristol town, Bristol County | [Town Clerk land evidence](https://bristolri.gov/386/Land-Evidence) | Clerk reports public index and images from 1959, index alone for 1943–1959, and office-held records back to 1680. The publisher describes an overlap at 1959; the exact boundary and retrieval were not tested. |
| Middletown town, Newport County | [Town Clerk land evidence](https://www.middletownri.gov/322/Land-Evidence) | Town confirms public land-evidence records and links an online search. Index and image start dates, login, copying terms, and completeness were not verified. |
| North Kingstown town, Washington County | [Town Clerk land records](https://www.northkingstownri.gov/340/Land-Records) | Clerk dates the computer index to November 1888 and describes copy arrangements for Book 140 onward and earlier physical books. Its online real-property link does not establish that all on-site books or images are available remotely. For earlier instruments, distinguish grantor and grantee series. |
| Warwick city, Kent County | [City Clerk deeds](https://www.warwickri.gov/199/Deeds) and [clerk's office](https://www.warwickri.gov/196/City-Clerks-Office) | City identifies its land-evidence custodian and describes in-person or mailed recordation. Index start, online image coverage and reuse not independently verified. Recordation instructions are not online retrieval. |
| Cumberland town, Providence County | [Town Clerk](https://www.cumberlandri.gov/247/Town-Clerk) | The clerk dates its online index and images to 1988, but describes images for 1988–1990 as sporadic. Earlier images are being added without a stated completion date. Printing and downloading can incur fees; access and coverage were not tested in the portal. |
| East Providence city, Providence County | [City Clerk](https://eastprovidenceri.gov/departments/city-clerk) and [land-evidence information](https://eastprovidenceri.gov/departments/city-clerk/land-evidence-records-information) | The clerk links a separate land-evidence search and publishes recording fees. Those fees are for recording, not evidence of search or copy costs. Index dates, image access, and account requirements remain unverified. |
| North Providence town, Providence County | [Town Clerk land evidence](https://northprovidenceri.gov/town-clerk/land-evidence/) | The town identifies its own recorder and links US Land Records. Do not use the Providence city route. Online date range, image access, and copy fees were not independently verified. |

For earlier material, start with the historic municipality and exact series. The [Rhode Island State Archives](https://www.sos.ri.gov/divisions/state-archives/research-and-events) is an additional historical discovery route, not a replacement for the municipal office. Record historical custodian and volume separately when verified. This pass verifies the statewide routing rule and 12 local source descriptions, not 39 portal checks. Remaining municipal checks: 27. No person, property or instrument query, downloads, accounts, or orders. Manual route only; no supported bulk interface or reuse terms were verified.
