@IsTest
private with sharing class FinalAiTranslationSpecTest {
    // BEGIN GENERATED TEST DATA
    // prettier-ignore
    private static final String FIXTURE = String.join(new List<String>{
        '{"header":{"title":"Service  😀\\tDesk","highlight":{"text":"Before you start"}},"layout":{"options":{"paneTitle":"Customer intake","advanceLabel":"Continue"}},"settings":{"completion":{"message":"<p>Thanks</p>","outcomes":[{"id":"out_low","name":"Unhappy","title":"We are sorry"},',
        '{"id":"out_high","message":"<p>Great</p>","buttonLabel":"Go"}]},"fieldDefaults":{"number":"Slider"}},"pages":[{"name":"Tell us about yourself","sections":[{"id":"sec_fixture","title":"Details","repeat":{"entryLabel":"Contact {index}"},"elements":[{"id":"el_fixture","type":"field","label":"Your name","help":"Given and family names","config":{"leftLabel":"Very  low","options":[{"value":"photo","label":"Photo","description":"Available","alt":"Form sample 😀"}]},"validation":[{"type":"required","message":"Required text"},',
        '{"id":"vr_fixture","type":"range","message":"Enter a valid value"}]},',
        '{"id":"el_copy","label":"Illustrated message","type":"richText","config":{"html":"<p><img src=\\"https://example.test/demo.png\\">Welcome 😀 {!el_text|friend}</p>"}},',
        '{"id":"el_text","type":"field","label":"Question text","config":{"inputType":"text"}},',
        '{"id":"el_textarea","type":"field","label":"Question textarea","config":{"inputType":"textarea"}},',
        '{"id":"el_number","type":"field","label":"Question number","config":{"inputType":"number"}},',
        '{"id":"el_currency","type":"field","label":"Question currency","config":{"inputType":"currency"}},',
        '{"id":"el_percent","type":"field","label":"Question percent","config":{"inputType":"percent"}},',
        '{"id":"el_date","type":"field","label":"Question date","config":{"inputType":"date"}},',
        '{"id":"el_datetime","type":"field","label":"Question datetime","config":{"inputType":"datetime"}},',
        '{"id":"el_email","type":"field","label":"Question email","config":{"inputType":"email"}},',
        '{"id":"el_phone","type":"field","label":"Question phone","config":{"inputType":"phone"}},',
        '{"id":"el_url","type":"field","label":"Question url","config":{"inputType":"url"}},',
        '{"id":"el_picklist","type":"field","label":"Question picklist","config":{"inputType":"picklist"}},',
        '{"id":"el_multipicklist","type":"field","label":"Question multipicklist","config":{"inputType":"multipicklist"}},',
        '{"id":"el_checkbox","type":"field","label":"Question checkbox","config":{"inputType":"checkbox"}},',
        '{"id":"el_rating","type":"rating","label":"Question rating","config":{"inputType":"rating"}},',
        '{"id":"el_nps","type":"nps","label":"Question nps","config":{"inputType":"nps"}},',
        '{"id":"el_scale","type":"scale","label":"Question scale","config":{"inputType":"scale"}}]},',
        '{"id":"sec_table","repeat":{"style":"table","childObject":"Contact"},"elements":[{"id":"yn","type":"yesNo","required":true},',
        '{"id":"service","type":"matrix","config":{"rows":[{"value":"a"}]},"validation":[{"type":"required"}]},',
        '{"id":"opinions","type":"likert","config":{"points":[]}},',
        '{"id":"custom","type":"matrix","config":{"points":[{"value":7,"label":"Always"}]}},',
        '{"id":"location","type":"field","config":{"inputType":"address","addressSearch":true},"required":true},',
        '{"id":"ref","type":"field","render":{"inputType":"reference"}},',
        '{"id":"fruit","type":"field","config":{"inputType":"picklist","allowOther":true,"options":[{"value":"apple"}]}},',
        '{"id":"pic","type":"imageChoice","config":{"options":[{"value":"photo"}]}},',
        '{"id":"file","type":"file","config":{"multiple":true,"accept":".txt"}},',
        '{"id":"otherFile","type":"file"},',
        '{"id":"rank","type":"ranking","config":{"options":[{"value":"coffee"}]}},',
        '{"id":"mood","type":"emojiScale"},',
        '{"id":"points","type":"rating","config":{"leftLabel":"Never"}}]},',
        '{"id":"read","repeat":{"childObject":"Case","readOnly":true},"elements":[]}]}],"translations":{"fr":{"page:0.name":"Parlez-nous de vous","el:el_fixture.msg:0":"Obligatoire","el:deleted.label":"À supprimer"}},"translationSources":{"fr":{"page:0.name":"page-source","el:el_fixture.msg:0":"fixture-source","el:deleted.label":"unused"}}}'
    }, '');
    // prettier-ignore
    private static final String EXPECTED = String.join(new List<String>{
        '[{"key":"header.title","source":"Service  😀\\tDesk","kind":"Form title","rich":true,"fingerprint":"4b07ba0e"},',
        '{"key":"header.highlight","source":"Before you start","kind":"Highlight","rich":false,"fingerprint":"ee8ba885"},',
        '{"key":"pane.title","source":"Customer intake","kind":"Pane title","rich":true,"fingerprint":"5a2573eb"},',
        '{"key":"page:0.name","source":"Tell us about yourself","kind":"Page name","rich":false,"fingerprint":"3969ee38"},',
        '{"key":"sec:sec_fixture.title","source":"Details","kind":"Section title","rich":false,"fingerprint":"0ec24245"},',
        '{"key":"sec:sec_fixture.addLabel","source":"Add another","kind":"Add button","rich":false,"fingerprint":"06719d97"},',
        '{"key":"sec:sec_fixture.removeLabel","source":"Remove","kind":"Remove button","rich":false,"fingerprint":"21a5901d"},',
        '{"key":"sec:sec_fixture.entryLabel","source":"Contact {index}","kind":"Entry name","rich":false,"fingerprint":"4f367675"},',
        '{"key":"el:el_fixture.label","source":"Your name","kind":"Question","rich":false,"fingerprint":"3a0663bd"},',
        '{"key":"el:el_fixture.help","source":"Given and family names","kind":"Help text","rich":false,"fingerprint":"21c942fd"},',
        '{"key":"el:el_fixture.leftLabel","source":"Very  low","kind":"Scale · left end","rich":false,"fingerprint":"93e8b923"},',
        '{"key":"el:el_fixture.opt:photo","source":"Photo","kind":"Option · photo","rich":false,"fingerprint":"53219983"},',
        '{"key":"el:el_fixture.optdesc:photo","source":"Available","kind":"Option description · photo","rich":false,"fingerprint":"72402638"},',
        '{"key":"el:el_fixture.optalt:photo","source":"Form sample 😀","kind":"Picture description · photo","rich":false,"fingerprint":"787ecc78"},',
        '{"key":"el:el_fixture.msg:0","source":"Required text","kind":"Error message","rich":false,"fingerprint":"591dc657"},',
        '{"key":"el:el_fixture.msg:vr_fixture","source":"Enter a valid value","kind":"Error message","rich":false,"fingerprint":"6010f1c9"},',
        '{"key":"el:el_copy.label","source":"Illustrated message","kind":"Question","rich":false,"fingerprint":"e8215119"},',
        '{"key":"el:el_copy.html","source":"<p><img src=\\"https://example.test/demo.png\\">Welcome 😀 {!el_text|friend}</p>","kind":"Content","rich":true,"fingerprint":"d41b0d1e"},',
        '{"key":"el:el_text.label","source":"Question text","kind":"Question","rich":false,"fingerprint":"e9756da8"},',
        '{"key":"el:el_textarea.label","source":"Question textarea","kind":"Question","rich":false,"fingerprint":"02300e21"},',
        '{"key":"el:el_number.label","source":"Question number","kind":"Question","rich":false,"fingerprint":"e2f89b9e"},',
        '{"key":"el:el_currency.label","source":"Question currency","kind":"Question","rich":false,"fingerprint":"ae8e9014"},',
        '{"key":"el:el_percent.label","source":"Question percent","kind":"Question","rich":false,"fingerprint":"c385ebf4"},',
        '{"key":"el:el_date.label","source":"Question date","kind":"Question","rich":false,"fingerprint":"5e03c3bb"},',
        '{"key":"el:el_datetime.label","source":"Question datetime","kind":"Question","rich":false,"fingerprint":"30a6e232"},',
        '{"key":"el:el_email.label","source":"Question email","kind":"Question","rich":false,"fingerprint":"0943012d"},',
        '{"key":"el:el_phone.label","source":"Question phone","kind":"Question","rich":false,"fingerprint":"0ae1ab3d"},',
        '{"key":"el:el_url.label","source":"Question url","kind":"Question","rich":false,"fingerprint":"a51e71f8"},',
        '{"key":"el:el_picklist.label","source":"Question picklist","kind":"Question","rich":false,"fingerprint":"b882ef4e"},',
        '{"key":"el:el_picklist.placeholder","source":"Select an Option","kind":"Placeholder","rich":false,"fingerprint":"4fac7215"},',
        '{"key":"el:el_multipicklist.label","source":"Question multipicklist","kind":"Question","rich":false,"fingerprint":"9ae66afd"},',
        '{"key":"el:el_checkbox.label","source":"Question checkbox","kind":"Question","rich":false,"fingerprint":"9f53f8fe"},',
        '{"key":"el:el_rating.label","source":"Question rating","kind":"Question","rich":false,"fingerprint":"97c5671e"},',
        '{"key":"el:el_nps.label","source":"Question nps","kind":"Question","rich":false,"fingerprint":"b622b06e"},',
        '{"key":"el:el_scale.label","source":"Question scale","kind":"Question","rich":false,"fingerprint":"43c7ea1f"},',
        '{"key":"sec:sec_table.addLabel","source":"Add another","kind":"Add button","rich":false,"fingerprint":"06719d97"},',
        '{"key":"sec:sec_table.removeLabel","source":"Remove","kind":"Remove button","rich":false,"fingerprint":"21a5901d"},',
        '{"key":"sec:sec_table.entryLabel","source":"Entry {index}","kind":"Entry name","rich":false,"fingerprint":"f54acc45"},',
        '{"key":"el:yn.yesLabel","source":"Yes","kind":"Yes label","rich":false,"fingerprint":"b3a43630"},',
        '{"key":"el:yn.noLabel","source":"No","kind":"No label","rich":false,"fingerprint":"61e6be1a"},',
        '{"key":"el:service.point:1","source":"Disagree","kind":"Column · 1","rich":false,"fingerprint":"8e6c94b9"},',
        '{"key":"el:service.point:2","source":"Neutral","kind":"Column · 2","rich":false,"fingerprint":"e9330778"},',
        '{"key":"el:service.point:3","source":"Agree","kind":"Column · 3","rich":false,"fingerprint":"c6362be3"},',
        '{"key":"el:service.point:4","source":"Strongly agree","kind":"Column · 4","rich":false,"fingerprint":"46e68935"},',
        '{"key":"el:service.row:a","source":"(untitled)","kind":"Statement · a","rich":false,"fingerprint":"7ac4e865"},',
        '{"key":"el:opinions.point:1","source":"Strongly disagree","kind":"Point · 1","rich":false,"fingerprint":"f5af6643"},',
        '{"key":"el:opinions.point:2","source":"Disagree","kind":"Point · 2","rich":false,"fingerprint":"8e6c94b9"},',
        '{"key":"el:opinions.point:3","source":"Neutral","kind":"Point · 3","rich":false,"fingerprint":"e9330778"},',
        '{"key":"el:opinions.point:4","source":"Agree","kind":"Point · 4","rich":false,"fingerprint":"c6362be3"},',
        '{"key":"el:opinions.point:5","source":"Strongly agree","kind":"Point · 5","rich":false,"fingerprint":"46e68935"},',
        '{"key":"el:custom.point:7","source":"Always","kind":"Column · 7","rich":false,"fingerprint":"ad4bbd04"},',
        '{"key":"el:location.ui:AddressStreet","source":"Street","kind":"Street label","rich":false,"fingerprint":"bc7a115e"},',
        '{"key":"el:location.ui:AddressCity","source":"City","kind":"City label","rich":false,"fingerprint":"906b3662"},',
        '{"key":"el:location.ui:AddressProvince","source":"State / Province","kind":"State or province label","rich":false,"fingerprint":"f4bfb1d5"},',
        '{"key":"el:location.ui:AddressPostalCode","source":"Zip / Postal code","kind":"Postal code label","rich":false,"fingerprint":"38566e1d"},',
        '{"key":"el:location.ui:AddressCountry","source":"Country","kind":"Country label","rich":false,"fingerprint":"04f4fe71"},',
        '{"key":"el:location.ui:AddressSearch","source":"Search for an address","kind":"Search label","rich":false,"fingerprint":"2e756ba5"},',
        '{"key":"el:ref.placeholder","source":"Search...","kind":"Placeholder","rich":false,"fingerprint":"19e3186d"},',
        '{"key":"el:fruit.placeholder","source":"Select an Option","kind":"Placeholder","rich":false,"fingerprint":"4fac7215"},',
        '{"key":"el:fruit.opt:apple","source":"apple","kind":"Option · apple","rich":false,"fingerprint":"10bc2abf"},',
        '{"key":"el:fruit.ui:Other","source":"Other…","kind":"Other option","rich":false,"fingerprint":"368826c9"},',
        '{"key":"el:fruit.ui:OwnAnswerPlaceholder","source":"Your own answer…","kind":"Other placeholder","rich":false,"fingerprint":"87da0036"},',
        '{"key":"el:pic.opt:photo","source":"(untitled)","kind":"Option · photo","rich":false,"fingerprint":"7ac4e865"},',
        '{"key":"el:rank.opt:coffee","source":"(untitled)","kind":"Option · coffee","rich":false,"fingerprint":"7ac4e865"},',
        '{"key":"el:mood.ui:VeryUnhappy","source":"Very unhappy","kind":"Emoji 1 · accessible name","rich":false,"fingerprint":"a20874fa"},',
        '{"key":"el:mood.ui:Unhappy","source":"Unhappy","kind":"Emoji 2 · accessible name","rich":false,"fingerprint":"aca2e9ec"},',
        '{"key":"el:mood.ui:Neutral","source":"Neutral","kind":"Emoji 3 · accessible name","rich":false,"fingerprint":"e9330778"},',
        '{"key":"el:mood.ui:Happy","source":"Happy","kind":"Emoji 4 · accessible name","rich":false,"fingerprint":"41bda2f1"},',
        '{"key":"el:mood.ui:VeryHappy","source":"Very happy","kind":"Emoji 5 · accessible name","rich":false,"fingerprint":"01eeb5bb"},',
        '{"key":"el:points.leftLabel","source":"Never","kind":"Scale · left end","rich":false,"fingerprint":"b2ff2b29"},',
        '{"key":"sec:read.addLabel","source":"Add another","kind":"Add button","rich":false,"fingerprint":"06719d97"},',
        '{"key":"sec:read.removeLabel","source":"Remove","kind":"Remove button","rich":false,"fingerprint":"21a5901d"},',
        '{"key":"sec:read.entryLabel","source":"Entry {index}","kind":"Entry name","rich":false,"fingerprint":"f54acc45"},',
        '{"key":"question:Required","source":"required","kind":"Required marker","rich":false,"fingerprint":"848c8620"},',
        '{"key":"question:EmailFormat","source":"Enter a valid email address.","kind":"Email format","rich":false,"fingerprint":"7f914f2a"},',
        '{"key":"question:ValueNotValid","source":"This value is not valid.","kind":"Validation error","rich":false,"fingerprint":"ea6c5afb"},',
        '{"key":"question:PleaseAnswer","source":"Please answer: {0}","kind":"Missing statements","rich":false,"fingerprint":"e9d26afd"},',
        '{"key":"question:SliderRange","source":"{0}, {1} to {2}","kind":"Slider range","rich":false,"fingerprint":"eee6426d"},',
        '{"key":"question:PageOf","source":"{0} of {1}","kind":"Rating score","rich":false,"fingerprint":"3131ba31"},',
        '{"key":"question:EmojiOf","source":"{0}, {1} of {2}","kind":"Emoji score","rich":false,"fingerprint":"669d1855"},',
        '{"key":"question:ScaleEnd","source":"{0} = {1}","kind":"Scale endpoint","rich":false,"fingerprint":"39c8863d"},',
        '{"key":"question:ScaleRange","source":"{0} to {1}","kind":"Scale range","rich":false,"fingerprint":"aa25c499"},',
        '{"key":"question:Row","source":"Row","kind":"Row heading","rich":false,"fingerprint":"a698b51b"},',
        '{"key":"question:Actions","source":"Actions","kind":"Actions heading","rich":false,"fingerprint":"e65fb504"},',
        '{"key":"question:RowN","source":"Row {0}","kind":"Row number","rich":false,"fingerprint":"f5bd7885"},',
        '{"key":"question:ViewAll","source":"View all in Salesforce","kind":"View all button","rich":false,"fingerprint":"f073ac69"},',
        '{"key":"question:OpensNewTab","source":"(opens in a new tab)","kind":"New tab notice","rich":false,"fingerprint":"cea87834"},',
        '{"key":"question:NewEntry","source":"New {0}","kind":"New entry name","rich":false,"fingerprint":"22783cef"},',
        '{"key":"question:ViewOnly","source":"View only","kind":"Read only","rich":false,"fingerprint":"bbba353a"},',
        '{"key":"question:ViewOnlySr","source":"You can see this {0} but not change it.","kind":"Read only notice","rich":false,"fingerprint":"80f04288"},',
        '{"key":"question:Open","source":"Open","kind":"Open button","rich":false,"fingerprint":"538b10e9"},',
        '{"key":"question:NameN","source":"{0} {1}","kind":"Record number","rich":false,"fingerprint":"f674507a"},',
        '{"key":"question:New","source":"New","kind":"New entry marker","rich":false,"fingerprint":"8b242db1"},',
        '{"key":"question:TryAgain","source":"Try again","kind":"Retry button","rich":false,"fingerprint":"213e90fa"},',
        '{"key":"question:NoValue","source":"No value","kind":"Empty value","rich":false,"fingerprint":"9579e8ef"},',
        '{"key":"question:AddressPartRequired","source":"{0} is required.","kind":"Required part","rich":false,"fingerprint":"ed2366e2"},',
        '{"key":"question:AddressNoMatches","source":"No matching addresses","kind":"No addresses","rich":false,"fingerprint":"bc8eab5d"},',
        '{"key":"question:AddressSearchDown","source":"Address search isn\'t available right now. Type the address below.","kind":"Search unavailable","rich":false,"fingerprint":"98ccb4a5"},',
        '{"key":"question:AddressSearchHint","source":"Pick an address, or fill it in below.","kind":"Search hint","rich":false,"fingerprint":"d6b81bb4"},',
        '{"key":"question:AddressFilled","source":"Address filled in. Check the fields below.","kind":"Selection confirmation","rich":false,"fingerprint":"c1bafe23"},',
        '{"key":"question:AddressGroupMore","source":", shows more addresses","kind":"More addresses","rich":false,"fingerprint":"a58a3cca"},',
        '{"key":"question:AddressSearching","source":"Searching…","kind":"Searching","rich":false,"fingerprint":"2713de23"},',
        '{"key":"question:ResultOne","source":"1 result","kind":"One result","rich":false,"fingerprint":"889eb0ed"},',
        '{"key":"question:ResultsMany","source":"{0} results","kind":"Result count","rich":false,"fingerprint":"648ce5f3"},',
        '{"key":"question:LookupSignIn","source":"Sign in to search","kind":"Sign-in prompt","rich":false,"fingerprint":"69511524"},',
        '{"key":"question:ClearNamed","source":"Clear {0}","kind":"Clear named field button","rich":false,"fingerprint":"e1a944b8"},',
        '{"key":"question:ClearSelection","source":"Clear selection","kind":"Clear selection button","rich":false,"fingerprint":"50a6b1e0"},',
        '{"key":"question:ResultsNamed","source":"{0} results","kind":"Named results","rich":false,"fingerprint":"648ce5f3"},',
        '{"key":"question:SearchResults","source":"Search results","kind":"Results list","rich":false,"fingerprint":"94f50c43"},',
        '{"key":"question:ThisSelection","source":"This selection","kind":"Selection name","rich":false,"fingerprint":"06a964b7"},',
        '{"key":"question:SelectionStale","source":"{0} may no longer be available. Choose again.","kind":"Selection changed","rich":false,"fingerprint":"743e83b9"},',
        '{"key":"question:Searching","source":"Searching…","kind":"Searching","rich":false,"fingerprint":"2713de23"},',
        '{"key":"question:TypeMore","source":"Type {0} or more characters","kind":"Minimum search length","rich":false,"fingerprint":"f22127a3"},',
        '{"key":"question:NoMatches","source":"No matches","kind":"No matches","rich":false,"fingerprint":"d29421ef"},',
        '{"key":"question:OtherAria","source":"{0} — your own answer","kind":"Answer field name","rich":false,"fingerprint":"0b675a26"},',
        '{"key":"question:ThisQuestion","source":"This question","kind":"Question name","rich":false,"fingerprint":"767df287"},',
        '{"key":"question:AddFile","source":"Add a file","kind":"Add file button","rich":false,"fingerprint":"33c0e163"},',
        '{"key":"question:RemoveFile","source":"Remove {0}","kind":"Remove file button","rich":false,"fingerprint":"58f26a23"},',
        '{"key":"question:FileUpTo","source":"up to {0}","kind":"Size limit","rich":false,"fingerprint":"7f322e67"},',
        '{"key":"question:FileReadFailed","source":"That file could not be read.","kind":"File read error","rich":false,"fingerprint":"10604c55"},',
        '{"key":"question:FileTooLarge","source":"{0} is larger than {1}.","kind":"File size error","rich":false,"fingerprint":"75b82610"},',
        '{"key":"question:Retry","source":"Retry","kind":"Retry button","rich":false,"fingerprint":"8036af59"},',
        '{"key":"question:UploadPreparing","source":"Preparing upload…","kind":"Preparing upload","rich":false,"fingerprint":"960f44f6"},',
        '{"key":"question:UploadReady","source":"Attached","kind":"Attached status","rich":false,"fingerprint":"9352f5d5"},',
        '{"key":"question:UploadChecking","source":"Checking upload…","kind":"Checking status","rich":false,"fingerprint":"e220d9f0"},',
        '{"key":"question:UploadUnavailable","source":"Files could not be verified. Try again or reload the form.","kind":"Upload unavailable","rich":false,"fingerprint":"4407a8eb"},',
        '{"key":"question:UploadStatusFailed","source":"Upload status is unknown. Retry checking or cancel this upload.","kind":"Upload check failed","rich":false,"fingerprint":"93fb0fc6"},',
        '{"key":"question:UploadSize","source":"These attachments exceed the allowed size. Choose a smaller file or remove an attachment.","kind":"Size error","rich":false,"fingerprint":"da74cfcf"},',
        '{"key":"question:AddFiles","source":"Add files","kind":"Add files button","rich":false,"fingerprint":"dd45c7bb"},',
        '{"key":"question:FileHintAccept","source":"{0} · {1}","kind":"Allowed types and size","rich":false,"fingerprint":"4015fd03"},',
        '{"key":"question:FileHintAny","source":"Any file type · {0}","kind":"Any file type","rich":false,"fingerprint":"69215630"},',
        '{"key":"question:MoveUp","source":"Move {0} up","kind":"Move up button","rich":false,"fingerprint":"eecc4cff"},',
        '{"key":"question:MoveDown","source":"Move {0} down","kind":"Move down button","rich":false,"fingerprint":"238a469a"},',
        '{"key":"question:RankMoved","source":"{0} moved to {1} of {2}","kind":"Move announcement","rich":false,"fingerprint":"1503fff9"},',
        '{"key":"submit.label","source":"Submit","kind":"Submit button","rich":false,"fingerprint":"4078e545"},',
        '{"key":"submit.nextLabel","source":"Next","kind":"Next button","rich":false,"fingerprint":"dce2da08"},',
        '{"key":"submit.backLabel","source":"Back","kind":"Back button","rich":false,"fingerprint":"c2954bc2"},',
        '{"key":"layout.advanceLabel","source":"Continue","kind":"Continue button","rich":false,"fingerprint":"ab43d664"},',
        '{"key":"done.message","source":"<p>Thanks</p>","kind":"Thank-you message","rich":true,"fingerprint":"c343272f"},',
        '{"key":"done.buttonLabel","source":"Continue","kind":"Thank-you button","rich":false,"fingerprint":"ab43d664"},',
        '{"key":"done.success","source":"Success! Your submission was recorded.","kind":"Toast message","rich":false,"fingerprint":"63870d5d"},',
        '{"key":"done.redirecting","source":"Taking you to the next page…","kind":"Toast redirect line","rich":false,"fingerprint":"a6ee1ada"},',
        '{"key":"done.redirectIn","source":"Taking you to the next page in {0} seconds…","kind":"Redirect countdown","rich":false,"fingerprint":"4d8ab722"},',
        '{"key":"outcome:out_low.title","source":"We are sorry","kind":"Thank-you title","rich":false,"fingerprint":"0a8dc71e"},',
        '{"key":"outcome:out_low.buttonLabel","source":"Continue","kind":"Thank-you button","rich":false,"fingerprint":"ab43d664"},',
        '{"key":"outcome:out_high.message","source":"<p>Great</p>","kind":"Thank-you message","rich":true,"fingerprint":"5f9fd955"},',
        '{"key":"outcome:out_high.buttonLabel","source":"Go","kind":"Thank-you button","rich":false,"fingerprint":"41d0c56b"}]'
    }, '');
    // prettier-ignore
    private static final String CHANGES = String.join(new List<String>{
        '[{"op":"addLanguage","language":"fr-ca"},',
        '{"op":"setTranslations","language":"fr_CA","translations":{"header.title":"  Service  😀 Québec  ","page:0.name":"À votre sujet","el:el_fixture.msg:0":"Erreur obligatoire","el:el_fixture.optalt:photo":"Exemple de photo","sec:sec_fixture.entryLabel":"Personne {index}","submit.nextLabel":"Suivant","submit.label":"Envoyer","outcome:out_low.title":"Nous sommes désolés","el:yn.yesLabel":"Oui","el:service.point:2":"Sans avis","el:location.ui:AddressCity":"Ville","question:Required":"obligatoire","question:MoveUp":"Monter {0}","el:el_copy.html":"<p><img src=\\"https://example.test/demo.png\\">Bonjour 😀 {!el_text|toi}</p>"}},',
        '{"op":"addLanguage","language":"es"},',
        '{"op":"setTranslations","language":"es","translations":{"header.title":"Servicio"}},',
        '{"op":"setTranslations","language":"fr_CA","translations":{"el:el_fixture.optalt:photo":" "}},',
        '{"op":"removeLanguage","language":"es"}]'
    }, '');
    // prettier-ignore
    private static final String EXPECTED_EDIT = String.join(new List<String>{
        '{"languages":{"default":"en_US","available":["en_US","fr_CA"]},"translations":{"fr":{"page:0.name":"Parlez-nous de vous","el:el_fixture.msg:0":"Obligatoire"},"fr_CA":{"header.title":"  Service  😀 Québec  ","page:0.name":"À votre sujet","el:el_fixture.msg:0":"Erreur obligatoire","sec:sec_fixture.entryLabel":"Personne {index}","submit.nextLabel":"Suivant","submit.label":"Envoyer","outcome:out_low.title":"Nous sommes désolés","el:yn.yesLabel":"Oui","el:service.point:2":"Sans avis","el:location.ui:AddressCity":"Ville","question:Required":"obligatoire","question:MoveUp":"Monter {0}","el:el_copy.html":"<p><img src=\\"https://example.test/demo.png\\">Bonjour 😀 {!el_text|toi}</p>"}},"translationSources":{"fr":{"page:0.name":"page-source","el:el_fixture.msg:0":"fixture-source"},"fr_CA":{"header.title":"4b07ba0e","page:0.name":"3969ee38","el:el_fixture.msg:0":"591dc657","sec:sec_fixture.entryLabel":"4f367675","submit.nextLabel":"dce2da08","submit.label":"4078e545","outcome:out_low.title":"0a8dc71e","el:yn.yesLabel":"b3a43630","el:service.point:2":"e9330778","el:location.ui:AddressCity":"906b3662","question:Required":"848c8620","question:MoveUp":"eecc4cff","el:el_copy.html":"d41b0d1e"}},"statuses":[{"key":"header.title","translation":"  Service  😀 Québec  ","status":"done"},',
        '{"key":"header.highlight","translation":"","status":"missing"},',
        '{"key":"pane.title","translation":"","status":"missing"},',
        '{"key":"page:0.name","translation":"À votre sujet","status":"done"},',
        '{"key":"sec:sec_fixture.title","translation":"","status":"missing"},',
        '{"key":"sec:sec_fixture.addLabel","translation":"","status":"missing"},',
        '{"key":"sec:sec_fixture.removeLabel","translation":"","status":"missing"},',
        '{"key":"sec:sec_fixture.entryLabel","translation":"Personne {index}","status":"done"},',
        '{"key":"el:el_fixture.label","translation":"","status":"missing"},',
        '{"key":"el:el_fixture.help","translation":"","status":"missing"},',
        '{"key":"el:el_fixture.leftLabel","translation":"","status":"missing"},',
        '{"key":"el:el_fixture.opt:photo","translation":"","status":"missing"},',
        '{"key":"el:el_fixture.optdesc:photo","translation":"","status":"missing"},',
        '{"key":"el:el_fixture.optalt:photo","translation":"","status":"missing"},',
        '{"key":"el:el_fixture.msg:0","translation":"Erreur obligatoire","status":"done"},',
        '{"key":"el:el_fixture.msg:vr_fixture","translation":"","status":"missing"},',
        '{"key":"el:el_copy.label","translation":"","status":"missing"},',
        '{"key":"el:el_copy.html","translation":"<p><img src=\\"https://example.test/demo.png\\">Bonjour 😀 {!el_text|toi}</p>","status":"done"},',
        '{"key":"el:el_text.label","translation":"","status":"missing"},',
        '{"key":"el:el_textarea.label","translation":"","status":"missing"},',
        '{"key":"el:el_number.label","translation":"","status":"missing"},',
        '{"key":"el:el_currency.label","translation":"","status":"missing"},',
        '{"key":"el:el_percent.label","translation":"","status":"missing"},',
        '{"key":"el:el_date.label","translation":"","status":"missing"},',
        '{"key":"el:el_datetime.label","translation":"","status":"missing"},',
        '{"key":"el:el_email.label","translation":"","status":"missing"},',
        '{"key":"el:el_phone.label","translation":"","status":"missing"},',
        '{"key":"el:el_url.label","translation":"","status":"missing"},',
        '{"key":"el:el_picklist.label","translation":"","status":"missing"},',
        '{"key":"el:el_picklist.placeholder","translation":"","status":"missing"},',
        '{"key":"el:el_multipicklist.label","translation":"","status":"missing"},',
        '{"key":"el:el_checkbox.label","translation":"","status":"missing"},',
        '{"key":"el:el_rating.label","translation":"","status":"missing"},',
        '{"key":"el:el_nps.label","translation":"","status":"missing"},',
        '{"key":"el:el_scale.label","translation":"","status":"missing"},',
        '{"key":"sec:sec_table.addLabel","translation":"","status":"missing"},',
        '{"key":"sec:sec_table.removeLabel","translation":"","status":"missing"},',
        '{"key":"sec:sec_table.entryLabel","translation":"","status":"missing"},',
        '{"key":"el:yn.yesLabel","translation":"Oui","status":"done"},',
        '{"key":"el:yn.noLabel","translation":"","status":"missing"},',
        '{"key":"el:service.point:1","translation":"","status":"missing"},',
        '{"key":"el:service.point:2","translation":"Sans avis","status":"done"},',
        '{"key":"el:service.point:3","translation":"","status":"missing"},',
        '{"key":"el:service.point:4","translation":"","status":"missing"},',
        '{"key":"el:service.row:a","translation":"","status":"missing"},',
        '{"key":"el:opinions.point:1","translation":"","status":"missing"},',
        '{"key":"el:opinions.point:2","translation":"","status":"missing"},',
        '{"key":"el:opinions.point:3","translation":"","status":"missing"},',
        '{"key":"el:opinions.point:4","translation":"","status":"missing"},',
        '{"key":"el:opinions.point:5","translation":"","status":"missing"},',
        '{"key":"el:custom.point:7","translation":"","status":"missing"},',
        '{"key":"el:location.ui:AddressStreet","translation":"","status":"missing"},',
        '{"key":"el:location.ui:AddressCity","translation":"Ville","status":"done"},',
        '{"key":"el:location.ui:AddressProvince","translation":"","status":"missing"},',
        '{"key":"el:location.ui:AddressPostalCode","translation":"","status":"missing"},',
        '{"key":"el:location.ui:AddressCountry","translation":"","status":"missing"},',
        '{"key":"el:location.ui:AddressSearch","translation":"","status":"missing"},',
        '{"key":"el:ref.placeholder","translation":"","status":"missing"},',
        '{"key":"el:fruit.placeholder","translation":"","status":"missing"},',
        '{"key":"el:fruit.opt:apple","translation":"","status":"missing"},',
        '{"key":"el:fruit.ui:Other","translation":"","status":"missing"},',
        '{"key":"el:fruit.ui:OwnAnswerPlaceholder","translation":"","status":"missing"},',
        '{"key":"el:pic.opt:photo","translation":"","status":"missing"},',
        '{"key":"el:rank.opt:coffee","translation":"","status":"missing"},',
        '{"key":"el:mood.ui:VeryUnhappy","translation":"","status":"missing"},',
        '{"key":"el:mood.ui:Unhappy","translation":"","status":"missing"},',
        '{"key":"el:mood.ui:Neutral","translation":"","status":"missing"},',
        '{"key":"el:mood.ui:Happy","translation":"","status":"missing"},',
        '{"key":"el:mood.ui:VeryHappy","translation":"","status":"missing"},',
        '{"key":"el:points.leftLabel","translation":"","status":"missing"},',
        '{"key":"sec:read.addLabel","translation":"","status":"missing"},',
        '{"key":"sec:read.removeLabel","translation":"","status":"missing"},',
        '{"key":"sec:read.entryLabel","translation":"","status":"missing"},',
        '{"key":"question:Required","translation":"obligatoire","status":"done"},',
        '{"key":"question:EmailFormat","translation":"","status":"missing"},',
        '{"key":"question:ValueNotValid","translation":"","status":"missing"},',
        '{"key":"question:PleaseAnswer","translation":"","status":"missing"},',
        '{"key":"question:SliderRange","translation":"","status":"missing"},',
        '{"key":"question:PageOf","translation":"","status":"missing"},',
        '{"key":"question:EmojiOf","translation":"","status":"missing"},',
        '{"key":"question:ScaleEnd","translation":"","status":"missing"},',
        '{"key":"question:ScaleRange","translation":"","status":"missing"},',
        '{"key":"question:Row","translation":"","status":"missing"},',
        '{"key":"question:Actions","translation":"","status":"missing"},',
        '{"key":"question:RowN","translation":"","status":"missing"},',
        '{"key":"question:ViewAll","translation":"","status":"missing"},',
        '{"key":"question:OpensNewTab","translation":"","status":"missing"},',
        '{"key":"question:NewEntry","translation":"","status":"missing"},',
        '{"key":"question:ViewOnly","translation":"","status":"missing"},',
        '{"key":"question:ViewOnlySr","translation":"","status":"missing"},',
        '{"key":"question:Open","translation":"","status":"missing"},',
        '{"key":"question:NameN","translation":"","status":"missing"},',
        '{"key":"question:New","translation":"","status":"missing"},',
        '{"key":"question:TryAgain","translation":"","status":"missing"},',
        '{"key":"question:NoValue","translation":"","status":"missing"},',
        '{"key":"question:AddressPartRequired","translation":"","status":"missing"},',
        '{"key":"question:AddressNoMatches","translation":"","status":"missing"},',
        '{"key":"question:AddressSearchDown","translation":"","status":"missing"},',
        '{"key":"question:AddressSearchHint","translation":"","status":"missing"},',
        '{"key":"question:AddressFilled","translation":"","status":"missing"},',
        '{"key":"question:AddressGroupMore","translation":"","status":"missing"},',
        '{"key":"question:AddressSearching","translation":"","status":"missing"},',
        '{"key":"question:ResultOne","translation":"","status":"missing"},',
        '{"key":"question:ResultsMany","translation":"","status":"missing"},',
        '{"key":"question:LookupSignIn","translation":"","status":"missing"},',
        '{"key":"question:ClearNamed","translation":"","status":"missing"},',
        '{"key":"question:ClearSelection","translation":"","status":"missing"},',
        '{"key":"question:ResultsNamed","translation":"","status":"missing"},',
        '{"key":"question:SearchResults","translation":"","status":"missing"},',
        '{"key":"question:ThisSelection","translation":"","status":"missing"},',
        '{"key":"question:SelectionStale","translation":"","status":"missing"},',
        '{"key":"question:Searching","translation":"","status":"missing"},',
        '{"key":"question:TypeMore","translation":"","status":"missing"},',
        '{"key":"question:NoMatches","translation":"","status":"missing"},',
        '{"key":"question:OtherAria","translation":"","status":"missing"},',
        '{"key":"question:ThisQuestion","translation":"","status":"missing"},',
        '{"key":"question:AddFile","translation":"","status":"missing"},',
        '{"key":"question:RemoveFile","translation":"","status":"missing"},',
        '{"key":"question:FileUpTo","translation":"","status":"missing"},',
        '{"key":"question:FileReadFailed","translation":"","status":"missing"},',
        '{"key":"question:FileTooLarge","translation":"","status":"missing"},',
        '{"key":"question:Retry","translation":"","status":"missing"},',
        '{"key":"question:UploadPreparing","translation":"","status":"missing"},',
        '{"key":"question:UploadReady","translation":"","status":"missing"},',
        '{"key":"question:UploadChecking","translation":"","status":"missing"},',
        '{"key":"question:UploadUnavailable","translation":"","status":"missing"},',
        '{"key":"question:UploadStatusFailed","translation":"","status":"missing"},',
        '{"key":"question:UploadSize","translation":"","status":"missing"},',
        '{"key":"question:AddFiles","translation":"","status":"missing"},',
        '{"key":"question:FileHintAccept","translation":"","status":"missing"},',
        '{"key":"question:FileHintAny","translation":"","status":"missing"},',
        '{"key":"question:MoveUp","translation":"Monter {0}","status":"done"},',
        '{"key":"question:MoveDown","translation":"","status":"missing"},',
        '{"key":"question:RankMoved","translation":"","status":"missing"},',
        '{"key":"submit.label","translation":"Envoyer","status":"done"},',
        '{"key":"submit.nextLabel","translation":"Suivant","status":"done"},',
        '{"key":"submit.backLabel","translation":"","status":"missing"},',
        '{"key":"layout.advanceLabel","translation":"","status":"missing"},',
        '{"key":"done.message","translation":"","status":"missing"},',
        '{"key":"done.buttonLabel","translation":"","status":"missing"},',
        '{"key":"done.success","translation":"","status":"missing"},',
        '{"key":"done.redirecting","translation":"","status":"missing"},',
        '{"key":"done.redirectIn","translation":"","status":"missing"},',
        '{"key":"outcome:out_low.title","translation":"Nous sommes désolés","status":"done"},',
        '{"key":"outcome:out_low.buttonLabel","translation":"","status":"missing"},',
        '{"key":"outcome:out_high.message","translation":"","status":"missing"},',
        '{"key":"outcome:out_high.buttonLabel","translation":"","status":"missing"}]}'
    }, '');
    // END GENERATED TEST DATA

    @IsTest
    static void matchesStudioTextKeysOrderAndFingerprints() {
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            FIXTURE
        );
        List<Object> expectedRows = (List<Object>) JSON.deserializeUntyped(
            EXPECTED
        );
        List<FinalAiTranslationSpec.Text> actual = FinalAiTranslationSpec.listTexts(
            spec
        );
        Assert.areEqual(expectedRows.size(), actual.size());
        for (Integer i = 0; i < actual.size(); i++) {
            FinalAiTranslationSpec.Text row = actual[i];
            Map<String, Object> expectedRow = (Map<String, Object>) expectedRows[
                i
            ];
            Assert.areEqual(expectedRow.get('key'), row.key);
            Assert.areEqual(expectedRow.get('source'), row.source);
            Assert.areEqual(expectedRow.get('kind'), row.kind);
            Assert.areEqual(expectedRow.get('rich'), row.rich);
            String fingerprint = FinalAiTranslationSpec.textFingerprint(
                row.source
            );
            Assert.areEqual(
                expectedRow.get('fingerprint'),
                fingerprint,
                row.key
            );
            Assert.areEqual(
                'done',
                FinalAiTranslationSpec.translationStatus(
                    row.source,
                    'Translated',
                    fingerprint
                )
            );
            Assert.areEqual(
                'changed',
                FinalAiTranslationSpec.translationStatus(
                    row.source,
                    'Translated',
                    null
                )
            );
            Assert.areEqual(
                'missing',
                FinalAiTranslationSpec.translationStatus(
                    row.source,
                    '\u00a0',
                    fingerprint
                )
            );
        }
    }

    @IsTest
    static void migratesRuleKeysAndPrunesDeletedTextInBothTables() {
        Map<String, Object> spec = (Map<String, Object>) JSON.deserializeUntyped(
            FIXTURE
        );
        FinalAiTranslationSpec.ensureAuthoringIds(spec);
        FinalAiTranslationSpec.ensureAuthoringIds(spec);
        List<FinalAiTranslationSpec.Text> texts = FinalAiTranslationSpec.listTexts(
            spec
        );
        String newKey;
        for (FinalAiTranslationSpec.Text row : texts) {
            if (row.source == 'Required text') {
                newKey = row.key;
            }
        }
        Assert.isNotNull(newKey);
        Assert.isTrue(
            Pattern.matches('el:el_fixture\\.msg:vr_[0-9a-z]{8}', newKey)
        );
        String pageKey;
        for (FinalAiTranslationSpec.Text entry : texts) {
            if (entry.source == 'Tell us about yourself') {
                pageKey = entry.key;
            }
        }
        Assert.isTrue(Pattern.matches('page:pg_[a-f0-9]{16}\\.name', pageKey));
        FinalAiTranslationSpec.pruneTranslations(spec, texts);
        for (
            String block : new List<String>{
                'translations',
                'translationSources'
            }
        ) {
            Map<String, Object> table = FinalMappingRules.asMap(
                FinalMappingRules.asMap(spec.get(block)).get('fr')
            );
            Assert.isFalse(table.containsKey('el:deleted.label'));
            Assert.isFalse(table.containsKey('el:el_fixture.msg:0'));
            Assert.isTrue(table.containsKey(newKey));
            Assert.isFalse(table.containsKey('page:0.name'));
            Assert.isTrue(table.containsKey(pageKey));
        }
    }

    @IsTest
    static void translationWritesMatchTheStudioFixture() {
        Map<String, Object> spec = FinalMappingRules.asMap(
            JSON.deserializeUntyped(FIXTURE)
        );
        List<Object> changes = FinalMappingRules.asList(
            JSON.deserializeUntyped(CHANGES)
        );
        Map<String, Object> expected = FinalMappingRules.asMap(
            JSON.deserializeUntyped(EXPECTED_EDIT)
        );

        for (Object raw : changes) {
            Map<String, Object> change = FinalMappingRules.asMap(raw);
            FinalAiTranslationSpec.apply(
                spec,
                (String) change.get('op'),
                change
            );
        }
        FinalAiTranslationSpec.pruneTranslations(
            spec,
            FinalAiTranslationSpec.listTexts(spec)
        );

        for (
            String property : new List<String>{
                'languages',
                'translations',
                'translationSources'
            }
        ) {
            Assert.areEqual(
                expected.get(property),
                spec.get(property),
                property
            );
        }
        Map<String, Object> described = FinalAiTranslationSpec.describe(
            spec,
            'fr-ca'
        );
        List<Object> sourceRows = FinalMappingRules.asList(
            described.get('texts')
        );
        List<Object> statuses = new List<Object>();
        for (Object raw : sourceRows) {
            Map<String, Object> row = FinalMappingRules.asMap(raw);
            statuses.add(
                new Map<String, Object>{
                    'key' => row.get('key'),
                    'translation' => row.get('translation'),
                    'status' => row.get('status')
                }
            );
        }
        Assert.areEqual(
            expected.get('statuses'),
            statuses,
            'The translated inventory stays in Studio text order.'
        );
    }

    @IsTest
    static void protectsDefaultsOnAllFormTypesAndPrunesOnlyRemovedQuestions() {
        Test.startTest();
        for (String kind : new List<String>{ 'form', 'survey', 'freeform' }) {
            Map<String, Object> spec = FinalMappingRules.asMap(
                JSON.deserializeUntyped(
                    '{"pages":[{"sections":[{"id":"s","elements":[{"id":"q","type":"yesNo","required":true}]}]}],"languages":{"default":"en_US","available":["en_US","fr"]}}'
                )
            );
            spec.put('form', new Map<String, Object>{ 'type' => kind });
            if (kind != 'survey')
                spec.put(
                    'submit',
                    new Map<String, Object>{ 'label' => 'Submit' }
                );
            Map<String, Object> changes = new Map<String, Object>{
                'submit.label' => 'Envoyer',
                'submit.nextLabel' => 'Suivant',
                'el:q.yesLabel' => 'Oui',
                'question:Required' => 'obligatoire'
            };
            FinalAiTranslationSpec.apply(
                spec,
                'setTranslations',
                new Map<String, Object>{
                    'language' => 'fr',
                    'translations' => changes
                }
            );
            FinalAiTranslationSpec.pruneTranslations(
                spec,
                FinalAiTranslationSpec.listTexts(spec)
            );
            Map<String, Object> labels = FinalMappingRules.asMap(
                FinalMappingRules.asMap(spec.get('translations')).get('fr')
            );
            Assert.areEqual(
                changes,
                labels,
                kind + ' keeps implicit and stored captions'
            );
            spec.put('pages', new List<Object>());
            FinalAiTranslationSpec.pruneTranslations(
                spec,
                FinalAiTranslationSpec.listTexts(spec)
            );
            Assert.areEqual(
                new Set<String>{ 'submit.label', 'submit.nextLabel' },
                labels.keySet(),
                kind + ' removes only obsolete keys'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void refusesOmittedButtonPlaceholder() {
        Map<String, Object> spec = FinalMappingRules.asMap(
            JSON.deserializeUntyped(FIXTURE)
        );
        Test.startTest();
        FinalAiTranslationSpec.apply(
            spec,
            'addLanguage',
            new Map<String, Object>{ 'language' => 'fr' }
        );
        try {
            FinalAiTranslationSpec.apply(
                spec,
                'setTranslations',
                new Map<String, Object>{
                    'language' => 'fr',
                    'translations' => new Map<String, Object>{
                        'question:MoveUp' => 'Monter'
                    }
                }
            );
            Assert.fail('Move up must retain the name of the item.');
        } catch (FinalAiChangeCatalog.RefusalException e) {
            Assert.isTrue(
                e.getMessage().contains('{0}'),
                'Explain which placeholder to keep.'
            );
        }
        Test.stopTest();
    }

    @IsTest
    static void guideUsesCurrentCatalogAndActualOperationExamples() {
        FinalAiChangeGuide.Request guide = new FinalAiChangeGuide.Request();
        guide.kind = 'survey';
        guide.layer = 'structure';
        FinalAiChangeGuide.Request invalidKind = new FinalAiChangeGuide.Request();
        invalidKind.kind = 'bad kind';
        FinalAiChangeGuide.Request invalidLayer = new FinalAiChangeGuide.Request();
        invalidLayer.layer = 'not a layer';

        List<FinalAiChangeGuide.Response> responses = FinalAiChangeGuide.invoke(
            new List<FinalAiChangeGuide.Request>{
                guide,
                invalidKind,
                invalidLayer
            }
        );
        Assert.isTrue(responses[0].ok);
        Assert.isFalse(responses[1].ok);
        Assert.isFalse(responses[2].ok);
        Map<String, Object> result = (Map<String, Object>) JSON.deserializeUntyped(
            responses[0].guideJson
        );
        Map<String, Object> themes = FinalMappingRules.asMap(
            result.get('themes')
        );
        Assert.areEqual('Forest Mist', themes.get('forestMist'));
        Assert.isFalse(themes.containsKey('forest'));
        Map<String, Object> layouts = FinalMappingRules.asMap(
            result.get('layouts')
        );
        Assert.areEqual('Conversational', layouts.get('splitHero:oneAtATime'));
        List<Object> operations = FinalMappingRules.asList(
            result.get('operations')
        );
        Assert.areEqual(15, operations.size());
        for (Object entry : operations) {
            Map<String, Object> operation = FinalMappingRules.asMap(entry);
            Assert.areEqual(
                operation.get('name'),
                FinalMappingRules.asMap(operation.get('example')).get('op')
            );
        }
    }
}
