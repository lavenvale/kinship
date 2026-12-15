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

## Maine: 16 counties, 17 current recording jurisdictions

Checked December 15, 2026. The [Maine Revenue Services registry directory](https://www.maine.gov/revenue/taxes/property-tax/transfer-tax/county-registries-of-deeds) and [Maine Registers of Deeds Association directory](https://www.maineregistryofdeeds.com/) route the state’s 16 counties to 17 recorder jurisdictions. Route Androscoggin, Cumberland, Franklin, Hancock, Kennebec, Knox, Lincoln, Oxford, Penobscot, Piscataquis, Sagadahoc, Somerset, Waldo, Washington and York to their single current registry. Route Aroostook to North or South. The shared statewide page is a directory linking separate search systems, not one searchable statewide deed index.

| Purpose | Publisher route | Coverage and limits |
| --- | --- | --- |
| Aroostook North and South | [33 M.R.S. §701](https://legislature.maine.gov/statutes/33/title33sec701.html); [North](https://www.searchiqs.com/mearn/); [South](https://www.searchiqs.com/mears/) | Choose the recorder by land location and the statutory township/range boundary; the northern office is in Fort Kent. Both district-specific landing pages were reached. The public HTML exposed account options; no guest search or district-specific image span was verified. Do not route by mailing city alone. |
| Oxford historical East/West | [County departments](https://www.oxfordcounty.org/departments); [P.L. 2017, ch. 330](https://legislature.maine.gov/legis/bills/bills_128th/chapters/PUBLIC330.asp); [current portal](https://www.searchiqs.com/meoxe/); [early-books guide](https://help.searchiqs.com/article/157-oxford-county-me) | One county register from January 2019, with the former Western district records retained separately. For historical research, keep the original East/West index and book series. The older state PDF lists an independent Western office; do not count it as a current registry. Historic volume coverage is guide-reported and edition-dependent, not tested. |
| Search and copy terms | [State land-division search guidance, p. 3](https://www11.maine.gov/dacf/lupc/application_forms/applications/BP_App_2024_Land_Division_Instructions.pdf#page=3); [33 M.R.S. §751](https://legislature.maine.gov/statutes/33/title33sec751.html) | The state describes free public searches, sometimes requiring registration. Standard electronic-copy allowances and fees are separate from search. Verify local access, image dates and terms at the chosen registry. This is not a bulk license or approval to incur fees. |

Manual route only: no documented public bulk interface or statewide deed API was verified. Preserve the exact recording district, record series, book and page or instrument number; tax maps and assessor records are separate discovery aids. No person searches, record images, downloads, logins, fees, or title assertions.
