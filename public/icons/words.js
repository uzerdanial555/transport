// Chinese, Malay and Tamil. Downloaded with the app, but only run once someone picks one of them (public/shell.js).
// It lives in icons/ because the firewall lets phones download everything in there.
// The rest of the app is written in English and knows nothing about this: whatever English appears on the page is swapped here, before it is painted.
// One line each: English|Chinese|Malay|Tamil. {} is any words, {n} a number, {h} a time, (s) an optional s; {1}, {2} put them back in any order.
// Anything without a line here stays in English, and so do names of stops, stations and roads, so they match the signs.
{
const WORDS=`
Plan|路线|Rancang|திட்டம்
Bus|巴士|Bas|பேருந்து
MRT map|地铁图|Peta MRT|MRT வரைபடம்
Main|主菜单|Menu utama|முதன்மைப் பட்டி
Public transport compass by Uzer Danial|公共交通指南，Uzer Danial 制作|Kompas pengangkutan awam oleh Uzer Danial|பொதுப் போக்குவரத்து வழிகாட்டி, Uzer Danial
From|从|Dari|புறப்படும் இடம்
To|到|Ke|சேரும் இடம்
Place, postal code or home|地点、邮区编号或“家”|Tempat, poskod atau rumah|இடம், அஞ்சல் எண் அல்லது வீடு
Clear From|清除起点|Kosongkan Dari|புறப்படும் இடத்தை அழி
Clear To|清除终点|Kosongkan Ke|சேரும் இடத்தை அழி
Find route|查找路线|Cari laluan|வழியைத் தேடு
Checking…|查询中…|Menyemak…|சரிபார்க்கிறது…
Edit|编辑|Ubah|திருத்து
Done|完成|Selesai|முடிந்தது
Put back removed places|恢复已删除的地点|Kembalikan tempat yang dibuang|நீக்கிய இடங்களை மீண்டும் சேர்
Add a favourite place|添加常去地点|Tambah tempat kegemaran|விருப்பமான இடத்தைச் சேர்
Place, address or postal code|地点、地址或邮区编号|Tempat, alamat atau poskod|இடம், முகவரி அல்லது அஞ்சல் குறியீடு
Name to show (optional)|显示名称（可不填）|Nama untuk dipaparkan (pilihan)|காட்ட வேண்டிய பெயர் (விருப்பம்)
Gym, school, Grandma|健身房、学校、外婆家|Gim, sekolah, rumah Nenek|உடற்பயிற்சிக் கூடம், பள்ளி, பாட்டி வீடு
Add place|添加地点|Tambah tempat|இடத்தைச் சேர்
Saved only on this phone or computer.|只保存在这台手机或电脑上。|Disimpan pada telefon atau komputer ini sahaja.|இந்தத் தொலைபேசி அல்லது கணினியில் மட்டும் சேமிக்கப்படும்.
Save|保存|Simpan|சேமி
Saved|已保存|Disimpan|சேமிக்கப்பட்டது
Enter where you are and where you’re going in Singapore.|请输入您在新加坡的位置和目的地。|Masukkan lokasi anda dan destinasi anda di Singapura.|சிங்கப்பூரில் நீங்கள் இருக்கும் இடத்தையும் செல்லும் இடத்தையும் உள்ளிடுங்கள்.
Routes are for leaving now.|路线以现在出发计算。|Laluan adalah untuk bertolak sekarang.|இப்போதே புறப்படுவதற்கான வழிகள்.
Check again|重新查询|Semak semula|மீண்டும் சரிபார்
Fewest changes first|换乘最少的优先|Pertukaran paling sedikit dahulu|குறைந்த மாற்றங்கள் முதலில்
Start trip|开始行程|Mula perjalanan|பயணத்தைத் தொடங்கு
End trip|结束行程|Tamatkan perjalanan|பயணத்தை முடி
Guides you on foot, on the bus and on the train.|步行、乘巴士和乘地铁时为您引路。|Memandu anda semasa berjalan kaki, menaiki bas dan kereta api.|நடக்கும்போதும், பேருந்திலும், ரயிலிலும் உங்களுக்கு வழிகாட்டும்.
Keep this screen open.|请保持屏幕开启。|Biarkan skrin ini terbuka.|இந்தத் திரையைத் திறந்தே வைத்திருங்கள்.
I’m on the train|我在车上了|Saya dalam kereta api|நான் ரயிலில் இருக்கிறேன்
Started by itself, as your location shows you moving.|位置显示您在移动，已自动开始倒数。|Dimulakan sendiri kerana lokasi anda menunjukkan anda bergerak.|நீங்கள் நகர்வதை இருப்பிடம் காட்டுவதால் தானாகத் தொடங்கியது.
Not on the train yet|还没上车|Belum naik kereta api|இன்னும் ரயிலில் ஏறவில்லை
Stations on this ride|沿途车站|Stesen dalam perjalanan ini|இந்தப் பயணத்தின் நிலையங்கள்
Zoom in|放大|Zum masuk|பெரிதாக்கு
Zoom out|缩小|Zum keluar|சிறிதாக்கு
Move left|左移|Gerak ke kiri|இடப்புறம் நகர்த்து
Move right|右移|Gerak ke kanan|வலப்புறம் நகர்த்து
Move up|上移|Gerak ke atas|மேலே நகர்த்து
Move down|下移|Gerak ke bawah|கீழே நகர்த்து
Whole route|整条路线|Seluruh laluan|முழு வழி
Whole map|整张地图|Seluruh peta|முழு வரைபடம்
Expand map|放大地图|Besarkan peta|வரைபடத்தை விரிவாக்கு
Back to me|回到我的位置|Kembali ke lokasi saya|என் இடத்திற்குத் திரும்பு
Tap the map to open it full screen.|点一下地图可全屏显示。|Ketik peta untuk membukanya pada skrin penuh.|முழுத் திரையில் காண வரைபடத்தைத் தட்டுங்கள்.
Drag to move, or use + and − to zoom.|拖动可移动，用 + 和 − 缩放。|Seret untuk bergerak, atau guna + dan − untuk zum.|நகர்த்த இழுக்கவும்; பெரிதாக்க, சிறிதாக்க + மற்றும் − பயன்படுத்தவும்.
Open in Google Maps|在谷歌地图中打开|Buka dalam Google Maps|Google Maps-இல் திற
Keep Da Map on your Home Screen|把 Da Map 放到主屏幕|Simpan Da Map pada Skrin Utama|Da Map-ஐ முகப்புத் திரையில் வையுங்கள்
Keep Da Map on this computer|把 Da Map 安装到这台电脑|Simpan Da Map pada komputer ini|Da Map-ஐ இந்தக் கணினியில் வையுங்கள்
Opens faster, even with bad signal.|信号不好也能更快打开。|Dibuka lebih pantas, walaupun isyarat lemah.|சிக்னல் குறைவாக இருந்தாலும் விரைவாகத் திறக்கும்.
Install|安装|Pasang|நிறுவு
Install app|安装应用|Pasang aplikasi|செயலியை நிறுவு
Show me how|教我怎么做|Tunjukkan caranya|எப்படி என்று காட்டு
Close and don’t show again|关闭，不再显示|Tutup dan jangan tunjuk lagi|மூடு, மீண்டும் காட்டாதே
Singapore right now|新加坡现在|Singapura sekarang|சிங்கப்பூர் இப்போது
Set home address|设置住家地址|Tetapkan alamat rumah|வீட்டு முகவரியை அமை
Turn on alerts|开启提醒|Hidupkan makluman|விழிப்பூட்டல்களை இயக்கு
Turn off alerts|关闭提醒|Matikan makluman|விழிப்பூட்டல்களை நிறுத்து
Buy me a coffee|请我喝杯咖啡|Belanja saya kopi|எனக்கு ஒரு காபி வாங்கித் தாருங்கள்
Route map|路线图|Peta laluan|வழி வரைபடம்
Close map|关闭地图|Tutup peta|வரைபடத்தை மூடு
Close|关闭|Tutup|மூடு
Add to Home Screen|添加到主屏幕|Tambah ke Skrin Utama|முகப்புத் திரையில் சேர்
A new version of Da Map is ready.|Da Map 有新版本了。|Versi baharu Da Map sudah sedia.|Da Map-இன் புதிய பதிப்பு தயார்.
Update|更新|Kemas kini|புதுப்பி
Live information needs a quick security check.|实时信息需要快速安全检查。|Maklumat langsung memerlukan pemeriksaan keselamatan ringkas.|நேரடித் தகவலுக்கு விரைவான பாதுகாப்புச் சோதனை தேவை.
Run check|开始检查|Jalankan pemeriksaan|சோதனையைத் தொடங்கு
Home|家|Rumah|வீடு
My location|我的位置|Lokasi saya|என் இடம்
{n} min|{1}分钟|{1} min|{1} நிமிடம்
{n} h|{1}小时|{1} jam|{1} மணிநேரம்
{n} h {n} min|{1}小时{2}分钟|{1} jam {2} min|{1} மணி {2} நிமிடம்
{n} stop(s)|{1}站|{1} hentian|{1} நிறுத்தங்கள்
{n} change(s)|换乘{1}次|{1} pertukaran|{1} மாற்றம்
No changes|不用换乘|Tiada pertukaran|மாற்றம் இல்லை
{} walking|步行{1}|berjalan kaki {1}|{1} நடை
{h} to {h}|{1}至{2}|{1} hingga {2}|{1} முதல் {2} வரை
Best match|最佳选择|Pilihan terbaik|சிறந்த தேர்வு
Fastest|最快|Terpantas|மிக விரைவு
Arrives sooner|更早到达|Tiba lebih awal|விரைவில் சென்றடையும்
May rain|可能下雨|Mungkin hujan|மழை வரலாம்
Walk|步行|Jalan kaki|நடை
Walk {}|步行{1}|Jalan kaki {1}|{1} நடை
to {}|到{1}|ke {1}|{1} செல்ல
Turns|转弯指示|Arah belokan|திருப்பங்கள்
Towards {}.|往{1}方向。|Menuju ke {1}.|{1} நோக்கி.
Towards {}|往{1}方向|Menuju ke {1}|{1} நோக்கி
Clockwise, towards {}|顺时针，往{1}方向|Ikut arah jam, menuju ke {1}|வலஞ்சுழியாக, {1} நோக்கி
Anticlockwise, towards {}|逆时针，往{1}方向|Lawan arah jam, menuju ke {1}|இடஞ்சுழியாக, {1} நோக்கி
Take {}|乘{1}|Naik {1}|{1} இல் ஏறுங்கள்
Change to {}|换乘{1}|Tukar ke {1}|{1} க்கு மாறுங்கள்
Change at {}|在{1}换乘|Tukar di {1}|{1} இல் மாறுங்கள்
Next station: {}.|下一站：{1}。|Stesen seterusnya: {1}.|அடுத்த நிலையம்: {1}.
Get off at {}, {n} stop(s).|在{1}下车，共{2}站。|Turun di {1}, {2} hentian.|{1} இல் இறங்குங்கள், {2} நிறுத்தங்கள்.
Get off at the next station, {}.|在下一站{1}下车。|Turun di stesen seterusnya, {1}.|அடுத்த நிலையமான {1} இல் இறங்குங்கள்.
Stay inside the station.|留在站内。|Kekal di dalam stesen.|நிலையத்திற்குள்ளேயே இருங்கள்.
Don’t tap out.|不要刷卡出站。|Jangan ketik keluar.|வெளியேற அட்டையைத் தட்டாதீர்கள்.
Tap out, then tap in again within 15 minutes.|请刷卡出站，并在15分钟内再刷卡进站。|Ketik keluar, kemudian ketik masuk semula dalam masa 15 minit.|அட்டையைத் தட்டி வெளியேறி, 15 நிமிடங்களுக்குள் மீண்டும் தட்டி உள்ளே செல்லுங்கள்.
{n} stop(s), {}.|{1}站，{2}。|{1} hentian, {2}.|{1} நிறுத்தங்கள், {2}.
Get off at {}, {h}|{2}在{1}下车|Turun di {1}, {2}|{1} இல் இறங்குங்கள், {2}
Get off at {}|在{1}下车|Turun di {1}|{1} இல் இறங்குங்கள்
Get off at {}.|在{1}下车。|Turun di {1}.|{1} இல் இறங்குங்கள்.
MRT exits from|地铁出口资料来自|Pintu keluar MRT daripada|MRT வெளியேறும் வழிகள்:
Leave by {}|从{1}出站|Keluar melalui {1}|{1} வழியாக வெளியேறவும்
Leave by {}.|从{1}出站。|Keluar melalui {1}.|{1} வழியாக வெளியேறவும்.
Arrive: {}|到达：{1}|Tiba: {1}|சேருமிடம்: {1}
Same route, leaving later: {}|同一路线，稍后出发：{1}|Laluan sama, bertolak kemudian: {1}|அதே வழி, பின்னர் புறப்படும் நேரம்: {1}
Bus {}|{1}路巴士|Bas {1}|பேருந்து {1}
the {} Line|{1}线|Laluan {1}|{1} தடம்
{} Line|{1}线|Laluan {1}|{1} தடம்
Loading stops…|正在加载车站…|Memuatkan hentian…|நிறுத்தங்களை ஏற்றுகிறது…
Stop-by-stop isn’t available for this bus.|这趟巴士没有逐站信息。|Maklumat setiap hentian tiada untuk bas ini.|இந்தப் பேருந்துக்கு நிறுத்த விவரம் இல்லை.
Stop {n}, {}|车站 {1}，{2}|Hentian {1}, {2}|நிறுத்தம் {1}, {2}
Route data differs.|路线资料有出入。|Data laluan berbeza.|வழித் தரவு வேறுபடுகிறது.
Check the stop signs.|请看车站牌。|Semak papan tanda hentian.|நிறுத்தப் பலகைகளைப் பாருங்கள்.
See all {n} stop(s)|查看全部{1}站|Lihat semua {1} hentian|{1} நிறுத்தங்களையும் காண்க
Board here|在这里上车|Naik di sini|இங்கே ஏறுங்கள்
Get off here|在这里下车|Turun di sini|இங்கே இறங்குங்கள்
Press the bell after this stop|过了这站就按铃|Tekan loceng selepas hentian ini|இந்த நிறுத்தத்திற்குப் பிறகு மணியை அழுத்துங்கள்
Get ready after this station|过了这站就准备下车|Bersedia selepas stesen ini|இந்த நிலையத்திற்குப் பிறகு தயாராகுங்கள்
Finding where you are…|正在查找您的位置…|Mencari lokasi anda…|உங்கள் இடத்தைத் தேடுகிறது…
Go to the stop for Bus {}|请先走到{1}路巴士的车站|Pergi ke hentian Bas {1} dahulu|முதலில் பேருந்து {1} நிறுத்தத்திற்குச் செல்லுங்கள்
The count starts when you’re at {}.|到达{1}后开始数站。|Kiraan bermula apabila anda di {1}.|நீங்கள் {1} வந்ததும் எண்ணிக்கை தொடங்கும்.
Waiting for Bus {}|正在等{1}路巴士|Menunggu Bas {1}|பேருந்து {1}-க்காகக் காத்திருக்கிறது
Then take Bus {} at {}.|然后在{2}搭{1}路巴士。|Kemudian naik Bas {1} di {2}.|பிறகு {2} இல் பேருந்து {1} ஏறுங்கள்.
Then take {} at {}.|然后在{2}搭{1}。|Kemudian naik {1} di {2}.|பிறகு {2} இல் {1} ஏறுங்கள்.
Almost at {}|快到{1}了|Hampir tiba di {1}|{1} நெருங்குகிறது
Check your stop.|请留意您的下车站。|Semak perhentian anda.|உங்கள் நிறுத்தத்தைப் பாருங்கள்.
Stop alert set for about {h}.|已设定下车提醒，约{1}。|Amaran perhentian ditetapkan sekitar {1}.|நிறுத்த அறிவிப்பு சுமார் {1}-க்கு அமைக்கப்பட்டது.
Turn on alerts to be told with the phone locked.|开启提醒，手机锁屏时也能收到通知。|Hidupkan amaran untuk diberitahu semasa telefon berkunci.|தொலைபேசி பூட்டியிருக்கும்போதும் தெரிவிக்க அறிவிப்புகளை இயக்கவும்.
Alerts are on for your stop, train disruptions and late buses on your trip. Your stop alert arrives even with the app closed.|已开启下车、列车故障和巴士延误提醒。即使关闭应用，也会收到下车提醒。|Amaran dihidupkan untuk perhentian anda, gangguan kereta api dan bas lewat. Amaran perhentian tiba walaupun aplikasi ditutup.|உங்கள் நிறுத்தம், ரயில் தடைகள், தாமதமான பேருந்துகளுக்கான அறிவிப்புகள் இயக்கப்பட்டன. செயலி மூடியிருந்தாலும் நிறுத்த அறிவிப்பு வரும்.
Board Bus {} at {}.|在{2}乘{1}路巴士。|Naik Bas {1} di {2}.|{2} இல் பேருந்து {1} ஏறுங்கள்.
The count starts once it’s moving.|开车后开始数站。|Kiraan bermula apabila bas bergerak.|பேருந்து நகர்ந்ததும் எண்ணிக்கை தொடங்கும்.
{n} stop(s) to go|还有{1}站|{1} hentian lagi|இன்னும் {1} நிறுத்தங்கள்
Next: {}.|下一站：{1}。|Seterusnya: {1}.|அடுத்தது: {1}.
Get ready, {n} stops to go|请准备，还有{1}站|Bersedia, {1} hentian lagi|தயாராகுங்கள், இன்னும் {1} நிறுத்தங்கள்
Press the bell now|现在请按铃|Tekan loceng sekarang|இப்போது மணியை அழுத்துங்கள்
Next stop is yours: {}.|下一站就是您的站：{1}。|Hentian seterusnya hentian anda: {1}.|அடுத்த நிறுத்தம் உங்களுடையது: {1}.
You’ve passed your stop|您已经过站了|Anda sudah terlepas hentian anda|உங்கள் நிறுத்தத்தைத் தாண்டிவிட்டீர்கள்
It was {}.|您的站是{1}。|Hentian anda {1}.|உங்கள் நிறுத்தம் {1}.
If you’re still on the bus, get off at the next stop.|如果还在车上，请在下一站下车。|Jika masih di dalam bas, turun di hentian seterusnya.|இன்னும் பேருந்தில் இருந்தால், அடுத்த நிறுத்தத்தில் இறங்குங்கள்.
Can’t find you|找不到您的位置|Tidak dapat mengesan anda|உங்கள் இடத்தைக் கண்டறிய முடியவில்லை
Last passed {} at {h}.|{2}经过{1}。|Terakhir melepasi {1} pada {2}.|கடைசியாக {1} ஐ {2} மணிக்குக் கடந்தீர்கள்.
You may be off this route|您可能不在这条路线上|Anda mungkin di luar laluan ini|நீங்கள் இந்த வழியில் இல்லாமல் இருக்கலாம்
Check the bus number, or ask the driver.|请看巴士号码，或问司机。|Semak nombor bas, atau tanya pemandu.|பேருந்து எண்ணைச் சரிபாருங்கள், அல்லது ஓட்டுநரிடம் கேளுங்கள்.
Which stop did you just pass?|您刚经过哪一站？|Hentian mana yang baru anda lepasi?|இப்போது எந்த நிறுத்தத்தைக் கடந்தீர்கள்?
Can’t tell where you are on this route|无法确定您在路线上的位置|Tidak pasti kedudukan anda di laluan ini|இந்த வழியில் நீங்கள் எங்கே என்று தெரியவில்லை
{}, {n} of {n} stops in|{1}，第{2}站，共{3}站|{1}, hentian {2} daripada {3}|{1}, {3} இல் {2} ஆவது நிறுத்தம்
About {} to go|大约还有{1}|Kira-kira {1} lagi|இன்னும் சுமார் {1}
Press the bell soon|快要按铃了|Tekan loceng sebentar lagi|விரைவில் மணியை அழுத்துங்கள்
No live position on trains.|列车上没有实时位置。|Tiada kedudukan langsung dalam kereta api.|ரயிலில் நேரடி இருப்பிடம் இல்லை.
Yours is the station after {}.|{1}的下一站就是您的站。|Stesen anda selepas {1}.|{1} க்கு அடுத்த நிலையம் உங்களுடையது.
It’s the next station.|就是下一站。|Ia stesen seterusnya.|அது அடுத்த நிலையம்.
About {n} min to {}.|约{1}分钟到{2}。|Kira-kira {1} min ke {2}.|{2} செல்ல சுமார் {1} நிமிடம்.
Arriving about {h} if you leave now.|现在出发，约{1}到达。|Tiba kira-kira {1} jika bertolak sekarang.|இப்போது புறப்பட்டால் சுமார் {1} மணிக்குச் சேரும்.
Arriving about {h} if you take the next bus.|搭下一班巴士，约{1}到达。|Tiba kira-kira {1} jika naik bas seterusnya.|அடுத்த பேருந்தில் ஏறினால் சுமார் {1} மணிக்குச் சேரும்.
Arriving about {h}.|约{1}到达。|Tiba kira-kira {1}.|சுமார் {1} மணிக்குச் சேரும்.
About {n} stop(s) to go|大约还有{1}站|Kira-kira {1} hentian lagi|இன்னும் சுமார் {1} நிறுத்தங்கள்
Next should be {}.|下一站应该是{1}。|Seterusnya sepatutnya {1}.|அடுத்தது {1} ஆக இருக்க வேண்டும்.
Get ready, {} is next|请准备，下一站是{1}|Bersedia, {1} seterusnya|தயாராகுங்கள், அடுத்தது {1}
Get off when the station sign says {}.|看到站牌写着{1}就下车。|Turun apabila papan tanda stesen tertulis {1}.|நிலையப் பலகையில் {1} என்று இருந்தால் இறங்குங்கள்.
You should be there about now.|您应该差不多到了。|Anda sepatutnya sudah hampir tiba.|நீங்கள் இப்போது அங்கே வந்திருக்க வேண்டும்.
Check the station sign.|请看站牌。|Semak papan tanda stesen.|நிலையப் பலகையைப் பாருங்கள்.
Tap the button once your train moves off, not while you wait.|列车开动后再点按钮，等车时不要点。|Ketik butang selepas kereta api bergerak, bukan semasa menunggu.|ரயில் நகர்ந்த பிறகு பொத்தானைத் தட்டுங்கள்; காத்திருக்கும்போது வேண்டாம்.
Then the stops count down.|之后就会开始倒数站数。|Kemudian hentian akan dikira.|பிறகு நிறுத்தங்கள் எண்ணப்படும்.
Estimated from train times, as GPS is weak underground.|根据行车时间估算，因为地下定位信号弱。|Anggaran daripada masa kereta api, kerana GPS lemah di bawah tanah.|நிலத்தடியில் GPS பலவீனமாக இருப்பதால், ரயில் நேரத்தைக் கொண்ட மதிப்பீடு.
Tap the station you’re at to correct it.|点一下您所在的车站即可更正。|Ketik stesen anda untuk membetulkannya.|சரிசெய்ய, நீங்கள் இருக்கும் நிலையத்தைத் தட்டுங்கள்.
About here|大约在这里|Kira-kira di sini|ஏறக்குறைய இங்கே
I’m at the bus stop|我到巴士站了|Saya di perhentian bas|நான் பேருந்து நிறுத்தத்தில் இருக்கிறேன்
I’m at the station|我到车站了|Saya di stesen|நான் நிலையத்தில் இருக்கிறேன்
You’re on {}|您在{1}上|Anda dalam {1}|நீங்கள் {1} இல் இருக்கிறீர்கள்
I got off|我下车了|Saya sudah turun|நான் இறங்கிவிட்டேன்
Still on {}|还在{1}上|Masih dalam {1}|இன்னும் {1} இல்
I’m on {}|我上了{1}|Saya dalam {1}|நான் {1} இல் இருக்கிறேன்
Location is off|定位已关闭|Lokasi dimatikan|இருப்பிடம் முடக்கப்பட்டுள்ளது
Allow location in your browser or phone settings.|请在浏览器或手机设置中允许定位。|Benarkan lokasi dalam tetapan pelayar atau telefon.|உலாவி அல்லது தொலைபேசி அமைப்புகளில் இருப்பிடத்தை அனுமதியுங்கள்.
Can’t show you on the map|无法在地图上显示您的位置|Tidak dapat menunjukkan anda pada peta|வரைபடத்தில் உங்களைக் காட்ட முடியவில்லை
This route has no walking directions|这条路线没有步行指示|Laluan ini tiada arah berjalan kaki|இந்த வழியில் நடைபாதை வழிகாட்டல் இல்லை
You’re not near a walking part of this trip|您不在这趟行程的步行路段附近|Anda tidak dekat dengan bahagian berjalan kaki|இந்தப் பயணத்தின் நடைப் பகுதிக்கு அருகில் நீங்கள் இல்லை
The closest one is about {} away.|最近的路段大约在{1}外。|Yang terdekat kira-kira {1} dari sini.|மிக அருகிலுள்ளது சுமார் {1} தொலைவில் உள்ளது.
Directions start when you get there.|到达那里后开始指路。|Panduan bermula apabila anda tiba di sana.|அங்கே சென்றதும் வழிகாட்டல் தொடங்கும்.
You’re there|您到了|Anda sudah tiba|வந்துவிட்டீர்கள்
Head {}|往{1}走|Jalan ke arah {1}|{1} திசையில் செல்லுங்கள்
Straight ahead|直走|Terus ke hadapan|நேராக முன்னே
Ahead, slightly left|前方偏左|Ke hadapan, sedikit ke kiri|முன்னே, சற்று இடப்புறம்
Ahead, slightly right|前方偏右|Ke hadapan, sedikit ke kanan|முன்னே, சற்று வலப்புறம்
To your left|在您左边|Di sebelah kiri anda|உங்கள் இடப்புறம்
To your right|在您右边|Di sebelah kanan anda|உங்கள் வலப்புறம்
Behind you, to the left|在您左后方|Di belakang kiri anda|உங்களுக்குப் பின்னால், இடப்புறம்
Behind you, to the right|在您右后方|Di belakang kanan anda|உங்களுக்குப் பின்னால், வலப்புறம்
Turn around|请掉头|Pusing ke belakang|பின்னால் திரும்புங்கள்
Straight line to {}: {}|到{1}的直线距离：{2}|Garis lurus ke {1}: {2}|{1} க்கு நேர்கோடு: {2}
Walking route: {} away from you|步行路线：离您{1}|Laluan jalan kaki: {1} dari anda|நடை வழி: உங்களிடமிருந்து {1}
Walking route: {}.|步行路线：{1}。|Laluan jalan kaki: {1}.|நடை வழி: {1}.
In {}: {}.|再走{1}：{2}。|Dalam {1}: {2}.|{1} இல்: {2}.
No compass reading yet, so the map keeps north at the top.|还没有指南针读数，地图保持北方朝上。|Belum ada bacaan kompas, jadi peta kekal dengan utara di atas.|திசைகாட்டி இன்னும் இயங்கவில்லை; வரைபடத்தின் மேற்பகுதி வடக்காக இருக்கும்.
The compass is unsure.|指南针不太准。|Kompas kurang tepat.|திசைகாட்டி துல்லியமாக இல்லை.
Move your phone in a figure 8, away from metal.|请远离金属，拿手机画“8”字。|Gerakkan telefon membentuk angka 8, jauh dari logam.|உலோகத்திலிருந்து விலகி, தொலைபேசியை 8 வடிவில் அசையுங்கள்.
north|北|utara|வடக்கு
north-east|东北|timur laut|வடகிழக்கு
east|东|timur|கிழக்கு
south-east|东南|tenggara|தென்கிழக்கு
south|南|selatan|தெற்கு
south-west|西南|barat daya|தென்மேற்கு
west|西|barat|மேற்கு
north-west|西北|barat laut|வடமேற்கு
central|中部|tengah|மத்திய பகுதி
central area|中部|kawasan tengah|மத்திய பகுதி
left|左边|kiri|இடப்புறம்
right|右边|kanan|வலப்புறம்
Turn left|左转|Belok kiri|இடப்புறம் திரும்புங்கள்
Turn right|右转|Belok kanan|வலப்புறம் திரும்புங்கள்
Turn left onto {}|左转进入{1}|Belok kiri ke {1}|{1} இல் இடப்புறம் திரும்புங்கள்
Turn right onto {}|右转进入{1}|Belok kanan ke {1}|{1} இல் வலப்புறம் திரும்புங்கள்
Turn left at {}|在{1}左转|Belok kiri di {1}|{1} அருகே இடப்புறம் திரும்புங்கள்
Turn right at {}|在{1}右转|Belok kanan di {1}|{1} அருகே வலப்புறம் திரும்புங்கள்
Turn left toward {}|往{1}方向左转|Belok kiri menuju {1}|{1} நோக்கி இடப்புறம் திரும்புங்கள்
Turn right toward {}|往{1}方向右转|Belok kanan menuju {1}|{1} நோக்கி வலப்புறம் திரும்புங்கள்
Slight left|稍向左转|Sedikit ke kiri|சற்று இடப்புறம் திரும்புங்கள்
Slight right|稍向右转|Sedikit ke kanan|சற்று வலப்புறம் திரும்புங்கள்
Slight left onto {}|稍向左转进入{1}|Sedikit ke kiri ke {1}|{1} இல் சற்று இடப்புறம் திரும்புங்கள்
Slight right onto {}|稍向右转进入{1}|Sedikit ke kanan ke {1}|{1} இல் சற்று வலப்புறம் திரும்புங்கள்
Sharp left|向左急转|Belok tajam ke kiri|கூர்மையாக இடப்புறம் திரும்புங்கள்
Sharp right|向右急转|Belok tajam ke kanan|கூர்மையாக வலப்புறம் திரும்புங்கள்
Head {} on {} toward {}|沿{2}往{1}走，朝{3}方向|Jalan ke {1} di {2} menuju {3}|{2} இல் {1} திசையில் {3} நோக்கிச் செல்லுங்கள்
Head {} on {}|沿{2}往{1}走|Jalan ke {1} di {2}|{2} இல் {1} திசையில் செல்லுங்கள்
Head {} toward {}|往{1}走，朝{2}方向|Jalan ke {1} menuju {2}|{1} திசையில் {2} நோக்கிச் செல்லுங்கள்
Continue onto {}|继续走{1}|Teruskan ke {1}|{1} இல் தொடருங்கள்
Continue straight|继续直走|Terus lurus|நேராகத் தொடருங்கள்
Take entrance {}|走{1}入口|Ambil pintu masuk {1}|நுழைவாயில் {1} வழியாகச் செல்லுங்கள்
Take exit {}|走{1}出口|Ambil pintu keluar {1}|வெளியேறும் வழி {1} மூலம் செல்லுங்கள்
Take the stairs|走楼梯|Guna tangga|படிக்கட்டில் செல்லுங்கள்
Walk to {}|步行到{1}|Jalan kaki ke {1}|{1} வரை நடந்து செல்லுங்கள்
Destination will be on the left|目的地在左边|Destinasi di sebelah kiri|சேருமிடம் இடப்புறம் இருக்கும்
Destination will be on the right|目的地在右边|Destinasi di sebelah kanan|சேருமிடம் வலப்புறம் இருக்கும்
Checking the wind…|正在查询风向…|Menyemak angin…|காற்றைச் சரிபார்க்கிறது…
Couldn’t get the wind right now.|暂时无法获取风向。|Maklumat angin tidak dapat diperoleh sekarang.|இப்போது காற்று விவரம் கிடைக்கவில்லை.
NEA wind stations at {h}.|环境局风速站，{1}。|Stesen angin NEA pada {1}.|NEA காற்று நிலையங்கள், {1}.
Wind from the weather forecast.|风向来自天气预报。|Angin daripada ramalan cuaca.|வானிலை முன்னறிவிப்பின்படி காற்று.
Couldn’t get NEA’s PM2.5 reading right now.|暂时无法获取环境局的PM2.5读数。|Bacaan PM2.5 NEA tidak dapat diperoleh sekarang.|NEA-இன் PM2.5 அளவு இப்போது கிடைக்கவில்லை.
PM2.5 {n} to {n} {}|PM2.5 {1}至{2} {3}|PM2.5 {1} hingga {2} {3}|PM2.5 {1} முதல் {2} வரை {3}
PM2.5 {n} {}|PM2.5 {1} {2}|PM2.5 {1} {2}|PM2.5 {1} {2}
Normal|正常|Normal|இயல்பு
Elevated|偏高|Meningkat|சற்று அதிகம்
High|高|Tinggi|அதிகம்
Very high|非常高|Sangat tinggi|மிக அதிகம்
across Singapore|全岛|di seluruh Singapura|சிங்கப்பூர் முழுவதும்
, highest in the {}|，{1}最高|, tertinggi di {1}|, அதிகபட்சம் {1}
Very hazy.|烟霾非常严重。|Sangat berjerebu.|மிகக் கடுமையான புகைமூட்டம்.
Keep time outdoors to a minimum.|尽量不要待在户外。|Kurangkan masa di luar seminimum mungkin.|வெளியில் இருப்பதை முடிந்தவரை தவிருங்கள்.
Hazy.|有烟霾。|Berjerebu.|புகைமூட்டம்.
Cut down on time outdoors.|请减少户外时间。|Kurangkan masa di luar.|வெளியில் இருக்கும் நேரத்தைக் குறையுங்கள்.
A bit hazy.|稍有烟霾。|Sedikit berjerebu.|சற்றுப் புகைமூட்டம்.
Go easy on hard exercise outdoors.|户外剧烈运动请适度。|Kurangkan senaman berat di luar.|வெளியில் கடுமையான உடற்பயிற்சியைக் குறையுங்கள்.
NEA reading at {h}.|环境局{1}读数。|Bacaan NEA pada {1}.|NEA அளவு, {1}.
NEA reading at {h}, not a forecast.|环境局{1}读数，不是预报。|Bacaan NEA pada {1}, bukan ramalan.|NEA அளவு, {1}; முன்னறிவிப்பு அல்ல.
Search a route for the weather on your trip.|查找路线即可看到行程天气。|Cari laluan untuk cuaca perjalanan anda.|உங்கள் பயணத்தின் வானிலைக்கு ஒரு வழியைத் தேடுங்கள்.
Hardly any wind, {n} to {n} km/h across the island.|几乎无风，全岛时速{1}至{2}公里。|Hampir tiada angin, {1} hingga {2} km/j di seluruh pulau.|காற்று மிகக் குறைவு, தீவு முழுவதும் மணிக்கு {1} முதல் {2} கி.மீ.
{} from the {}, {n} to {n} km/h across the island.|{1}，来自{2}方，全岛时速{3}至{4}公里。|{1} dari {2}, {3} hingga {4} km/j di seluruh pulau.|{2} திசையிலிருந்து {1}, தீவு முழுவதும் மணிக்கு {3} முதல் {4} கி.மீ.
{}, blowing in different directions, {n} to {n} km/h across the island.|{1}，风向不定，全岛时速{2}至{3}公里。|{1}, bertiup ke pelbagai arah, {2} hingga {3} km/j di seluruh pulau.|{1}, வெவ்வேறு திசைகளில், தீவு முழுவதும் மணிக்கு {2} முதல் {3} கி.மீ.
{} from the {}, about {n} km/h.|{1}，来自{2}方，时速约{3}公里。|{1} dari {2}, kira-kira {3} km/j.|{2} திசையிலிருந்து {1}, மணிக்குச் சுமார் {3} கி.மீ.
Hardly any wind, about {n} km/h.|几乎无风，时速约{1}公里。|Hampir tiada angin, kira-kira {1} km/j.|காற்று மிகக் குறைவு, மணிக்குச் சுமார் {1} கி.மீ.
Light breeze|微风|Bayu lembut|இலேசான காற்று
Breezy|有风|Berangin|மிதமான காற்று
Strong wind|强风|Angin kencang|பலத்த காற்று
Pause wind|暂停风向动画|Jeda angin|காற்றை நிறுத்து
Play wind|播放风向动画|Mainkan angin|காற்றை இயக்கு
The moon isn’t up right now.|月亮现在还没出来。|Bulan belum kelihatan sekarang.|நிலவு இப்போது தெரியவில்லை.
Sun almost overhead.|太阳几乎在头顶。|Matahari hampir tegak di atas kepala.|சூரியன் ஏறக்குறைய தலைக்கு மேல்.
Sun almost overhead, likely behind cloud.|太阳几乎在头顶，可能被云遮住。|Matahari hampir tegak di atas, mungkin di balik awan.|சூரியன் ஏறக்குறைய தலைக்கு மேல், மேகத்தின் பின்னால் இருக்கலாம்.
Sun in the {}.|太阳在{1}方。|Matahari di {1}.|சூரியன் {1} திசையில்.
Sun in the {}, likely behind cloud.|太阳在{1}方，可能被云遮住。|Matahari di {1}, mungkin di balik awan.|சூரியன் {1} திசையில், மேகத்தின் பின்னால் இருக்கலாம்.
New moon|新月|Anak bulan|அமாவாசை
Crescent moon|弯月|Bulan sabit|பிறை நிலவு
Half moon|半月|Separuh bulan|அரை நிலவு
Nearly full moon|将近满月|Hampir bulan penuh|ஏறக்குறைய முழு நிலவு
Full moon|满月|Bulan penuh|முழு நிலவு
Just past full moon|刚过满月|Baru lepas bulan penuh|முழு நிலவுக்குச் சற்றுப் பிறகு
Singapore from above.|从上空看新加坡。|Singapura dari atas.|மேலிருந்து சிங்கப்பூர்.
Live bus times and crowd levels are off.|实时巴士时间和拥挤程度已关闭。|Masa bas langsung dan tahap kesesakan dimatikan.|நேரடிப் பேருந்து நேரமும் கூட்ட அளவும் முடக்கப்பட்டுள்ளன.
You seem to be offline, so there is no live LTA data.|您似乎没有上网，所以没有陆交局实时资料。|Anda nampaknya di luar talian, jadi tiada data langsung LTA.|நீங்கள் இணையத்தில் இல்லை போலும்; நேரடி LTA தரவு இல்லை.
No major train disruptions reported by LTA.|陆交局没有重大列车故障报告。|Tiada gangguan besar kereta api dilaporkan LTA.|LTA பெரிய ரயில் தடங்கல் எதையும் அறிவிக்கவில்லை.
Train notice|列车通知|Notis kereta api|ரயில் அறிவிப்பு
Bus {} in {n} min|{1}路巴士{2}分钟后到|Bas {1} dalam {2} min|பேருந்து {1}: {2} நிமிடத்தில்
Bus {} in {n} min (timetable)|{1}路巴士{2}分钟后到（按时间表）|Bas {1} dalam {2} min (jadual)|பேருந்து {1}: {2} நிமிடத்தில் (கால அட்டவணை)
Then {n} min|之后{1}分钟|Kemudian {1} min|பிறகு {1} நிமிடம்
Then {n} min (timetable)|之后{1}分钟（按时间表）|Kemudian {1} min (jadual)|பிறகு {1} நிமிடம் (கால அட்டவணை)
Then {n} and {n} min|之后{1}和{2}分钟|Kemudian {1} dan {2} min|பிறகு {1}, {2} நிமிடம்
Then {n} and {n} min (timetable)|之后{1}和{2}分钟（按时间表）|Kemudian {1} dan {2} min (jadual)|பிறகு {1}, {2} நிமிடம் (கால அட்டவணை)
Bus {} is arriving|{1}路巴士即将到站|Bas {1} hampir tiba|பேருந்து {1} வந்துகொண்டிருக்கிறது
Bus {} is arriving (timetable)|{1}路巴士即将到站（按时间表）|Bas {1} hampir tiba (jadual)|பேருந்து {1} வந்துகொண்டிருக்கிறது (கால அட்டவணை)
Train alerts checked at {h}.|列车消息查询于{1}。|Makluman kereta api disemak pada {1}.|ரயில் அறிவிப்புகள் சரிபார்த்த நேரம் {1}.
Couldn’t check for train disruptions right now.|暂时无法查询列车故障。|Gangguan kereta api tidak dapat disemak sekarang.|ரயில் தடங்கல்களை இப்போது சரிபார்க்க முடியவில்லை.
Your chosen trip uses this line.|您选的行程会经过这条线。|Perjalanan pilihan anda menggunakan laluan ini.|நீங்கள் தேர்ந்த பயணம் இந்தத் தடத்தைப் பயன்படுத்துகிறது.
{} disrupted|{1}发生故障|{1} tergendala|{1} தடங்கல்
Train service disrupted|列车服务受阻|Perkhidmatan kereta api tergendala|ரயில் சேவை தடங்கல்
LTA hasn’t said which line yet.|陆交局还没说明是哪条线。|LTA belum menyatakan laluan mana.|எந்தத் தடம் என்று LTA இன்னும் கூறவில்லை.
LTA notice|陆交局通知|Notis LTA|LTA அறிவிப்பு
{} to {}, both directions.|{1}至{2}，双向。|{1} hingga {2}, kedua-dua arah.|{1} முதல் {2} வரை, இரு திசைகளிலும்.
{} to {}, towards {}.|{1}至{2}，往{3}方向。|{1} hingga {2}, menuju {3}.|{1} முதல் {2} வரை, {3} நோக்கி.
Free buses are running.|有免费巴士。|Bas percuma disediakan.|இலவசப் பேருந்துகள் இயங்குகின்றன.
Free shuttle buses are running.|有免费接驳巴士。|Bas ulang-alik percuma disediakan.|இலவச இணைப்புப் பேருந்துகள் இயங்குகின்றன.
East-West Line|东西线|Laluan Timur-Barat|கிழக்கு-மேற்கு தடம்
North-South Line|南北线|Laluan Utara-Selatan|வடக்கு-தெற்கு தடம்
North East Line|东北线|Laluan Timur Laut|வடகிழக்குத் தடம்
Circle Line|环线|Laluan Circle|வட்டத் தடம்
Downtown Line|滨海市区线|Laluan Downtown|டௌன்டவுன் தடம்
Thomson-East Coast Line|汤申—东海岸线|Laluan Thomson-East Coast|தாம்சன்-ஈஸ்ட் கோஸ்ட் தடம்
Bus {} is late|{1}路巴士误点|Bas {1} lewat|பேருந்து {1} தாமதம்
About {n} min later than planned at {}.|{2}比预定晚约{1}分钟。|Kira-kira {1} min lewat daripada jadual di {2}.|{2} இல் திட்டமிட்டதைவிடச் சுமார் {1} நிமிடம் தாமதம்.
About {n} min later than planned.|比预定晚约{1}分钟。|Kira-kira {1} min lewat daripada jadual.|திட்டமிட்டதைவிடச் சுமார் {1} நிமிடம் தாமதம்.
This browser can’t show alerts.|这个浏览器不能显示提醒。|Pelayar ini tidak dapat memaparkan makluman.|இந்த உலாவியால் விழிப்பூட்டல்களைக் காட்ட முடியாது.
On iPhone, add the app to your Home Screen first, then turn them on there.|用 iPhone 时，请先把应用添加到主屏幕，再在那里开启。|Pada iPhone, tambah aplikasi ke Skrin Utama dahulu, kemudian hidupkan di sana.|iPhone-இல், முதலில் செயலியை முகப்புத் திரையில் சேர்த்து, பின்னர் அங்கே இயக்குங்கள்.
Alerts are off.|提醒已关闭。|Makluman dimatikan.|விழிப்பூட்டல்கள் நிறுத்தப்பட்டன.
Alerts are on|提醒已开启|Makluman dihidupkan|விழிப்பூட்டல்கள் இயக்கத்தில் உள்ளன
This is what an alert looks like.|提醒就是这个样子。|Beginilah rupa makluman.|விழிப்பூட்டல் இப்படித்தான் இருக்கும்.
Alerts are blocked.|提醒被阻止了。|Makluman disekat.|விழிப்பூட்டல்கள் தடுக்கப்பட்டுள்ளன.
Allow notifications for this app in your browser or phone settings, then try again.|请在浏览器或手机设置中允许通知，然后再试。|Benarkan pemberitahuan dalam tetapan pelayar atau telefon, kemudian cuba lagi.|உலாவி அல்லது தொலைபேசி அமைப்புகளில் அறிவிப்புகளை அனுமதித்து, மீண்டும் முயலுங்கள்.
Alerts are on for train disruptions and late buses on your trip.|已开启列车故障和巴士误点提醒。|Makluman dihidupkan untuk gangguan kereta api dan bas lewat dalam perjalanan anda.|ரயில் தடங்கல், தாமதமான பேருந்து ஆகியவற்றுக்கு விழிப்பூட்டல் இயக்கப்பட்டது.
They work while the app is open or in the background, not after it is closed.|应用打开或在后台时有效，关闭后无效。|Ia berfungsi semasa aplikasi terbuka atau di latar belakang, bukan selepas ditutup.|செயலி திறந்திருக்கும்போதோ பின்னணியில் இருக்கும்போதோ மட்டும் இயங்கும்; மூடிய பிறகு இயங்காது.
Checking live bus times…|正在查询实时巴士时间…|Menyemak masa bas langsung…|நேரடிப் பேருந்து நேரத்தைச் சரிபார்க்கிறது…
No live bus times|没有实时巴士时间|Tiada masa bas langsung|நேரடிப் பேருந்து நேரம் இல்லை
Live bus times aren’t available right now|暂时没有实时巴士时间|Masa bas langsung tiada sekarang|நேரடிப் பேருந்து நேரம் இப்போது இல்லை
Live times are out of date.|实时时间已过时。|Masa langsung sudah lapuk.|நேரடி நேரங்கள் பழையவை.
Tap Check again.|请点“重新查询”。|Ketik Semak semula.|“மீண்டும் சரிபார்” என்பதைத் தட்டுங்கள்.
LTA has no live estimate for this bus right now|陆交局暂时没有这趟巴士的实时预计|LTA tiada anggaran langsung untuk bas ini sekarang|இந்தப் பேருந்துக்கு LTA-இடம் இப்போது நேரடி மதிப்பீடு இல்லை
No live times for this stop|这个车站没有实时时间|Tiada masa langsung untuk hentian ini|இந்த நிறுத்தத்திற்கு நேரடி நேரம் இல்லை
Live|实时|Langsung|நேரடி
Arriving|即将到站|Hampir tiba|வந்துகொண்டிருக்கிறது
seats|有座位|ada tempat duduk|இருக்கை உண்டு
standing room|可站立|ada ruang berdiri|நிற்க இடம் உண்டு
nearly full|快满了|hampir penuh|ஏறக்குறைய நிறைந்துள்ளது
timetable|按时间表|jadual|கால அட்டவணை
The outlined bus is the first you can catch.|有边框的是您赶得上的第一班。|Bas yang dibingkai ialah yang pertama anda sempat naiki.|கட்டமிட்ட பேருந்தே நீங்கள் பிடிக்கக்கூடிய முதல் பேருந்து.
These leave before you can walk there.|您走到之前这些巴士就开走了。|Bas ini bertolak sebelum anda sempat sampai.|நீங்கள் நடந்து செல்வதற்குள் இவை புறப்பட்டுவிடும்.
You reach this stop after these buses.|您会在这些巴士之后才到站。|Anda tiba di hentian ini selepas bas-bas ini.|இந்தப் பேருந்துகளுக்குப் பிறகே நீங்கள் இந்த நிறுத்தத்தை அடைவீர்கள்.
Check again closer to the time.|请临近时再查。|Semak semula apabila hampir masanya.|நேரம் நெருங்கும்போது மீண்டும் சரிபாருங்கள்.
This stop has buses in both directions, so check the sign.|这个车站有双向巴士，请看车牌。|Hentian ini ada bas dua arah, jadi semak papan tanda.|இந்த நிறுத்தத்தில் இரு திசைப் பேருந்துகளும் உள்ளன; பலகையைப் பாருங்கள்.
As of {h}.|截至{1}。|Setakat {1}.|{1} நிலவரம்.
Where are you going?|您要去哪里？|Anda hendak ke mana?|எங்கே செல்கிறீர்கள்?
Where are you starting from?|您从哪里出发？|Anda bertolak dari mana?|எங்கிருந்து புறப்படுகிறீர்கள்?
Type a place, or tap My location.|请输入地点，或点“我的位置”。|Taip tempat, atau ketik Lokasi saya.|இடத்தைத் தட்டச்சு செய்யுங்கள், அல்லது “என் இடம்” என்பதைத் தட்டுங்கள்.
Finding routes to {}…|正在查找到{1}的路线…|Mencari laluan ke {1}…|{1} செல்லும் வழிகளைத் தேடுகிறது…
No public transport route found to “{}” right now.|暂时找不到到“{1}”的公共交通路线。|Tiada laluan pengangkutan awam ke “{1}” sekarang.|“{1}” செல்ல இப்போது பொதுப் போக்குவரத்து வழி இல்லை.
Check the spelling, or try a postal code.|请检查拼写，或试试邮区编号。|Semak ejaan, atau cuba poskod.|எழுத்துகளைச் சரிபாருங்கள், அல்லது அஞ்சல் குறியீட்டை முயலுங்கள்.
Services may also have stopped for the night.|也可能是末班车已过。|Perkhidmatan mungkin sudah tamat untuk malam ini.|இன்றிரவு சேவைகள் முடிந்திருக்கலாம்.
Couldn’t get routes.|无法获取路线。|Laluan tidak dapat diperoleh.|வழிகளைப் பெற முடியவில்லை.
That’s a lot of searches in a short time.|短时间内查询太多次了。|Terlalu banyak carian dalam masa singkat.|குறுகிய நேரத்தில் பல தேடல்கள்.
Wait about 10 minutes, then try again.|请等大约10分钟再试。|Tunggu kira-kira 10 minit, kemudian cuba lagi.|சுமார் 10 நிமிடம் காத்திருந்து மீண்டும் முயலுங்கள்.
Today’s Google Maps limit is used up.|今天的谷歌地图次数已用完。|Had Google Maps hari ini sudah habis.|இன்றைய Google Maps வரம்பு முடிந்தது.
Try again later.|请稍后再试。|Cuba lagi nanti.|பின்னர் முயலுங்கள்.
Google couldn’t find one of those places.|谷歌找不到其中一个地点。|Google tidak menemui salah satu tempat itu.|அந்த இடங்களில் ஒன்றை Google கண்டறியவில்லை.
One of those places can’t be used.|其中一个地点不能使用。|Salah satu tempat itu tidak boleh digunakan.|அந்த இடங்களில் ஒன்றைப் பயன்படுத்த முடியாது.
It must be in Singapore.|必须是在新加坡。|Ia mesti di Singapura.|அது சிங்கப்பூரில் இருக்க வேண்டும்.
Google Maps didn’t answer.|谷歌地图没有回应。|Google Maps tidak menjawab.|Google Maps பதிலளிக்கவில்லை.
Try again in a moment.|请稍等再试。|Cuba lagi sebentar.|சற்று நேரத்தில் மீண்டும் முயலுங்கள்.
You seem to be offline.|您似乎没有上网。|Anda nampaknya di luar talian.|நீங்கள் இணையத்தில் இல்லை போலும்.
Connect, then try again.|请连接网络后再试。|Sambung ke Internet, kemudian cuba lagi.|இணையத்தில் இணைந்து மீண்டும் முயலுங்கள்.
Location is turned off for this app.|这个应用的定位已关闭。|Lokasi dimatikan untuk aplikasi ini.|இந்தச் செயலிக்கு இருப்பிடம் முடக்கப்பட்டுள்ளது.
Allow it in your browser or phone settings, or type a place.|请在浏览器或手机设置中允许，或输入地点。|Benarkannya dalam tetapan pelayar atau telefon, atau taip tempat.|உலாவி அல்லது தொலைபேசி அமைப்புகளில் அனுமதியுங்கள், அல்லது இடத்தைத் தட்டச்சு செய்யுங்கள்.
Allow it in your browser or phone settings, or search for a stop.|请在浏览器或手机设置中允许，或查找车站。|Benarkannya dalam tetapan pelayar atau telefon, atau cari hentian.|உலாவி அல்லது தொலைபேசி அமைப்புகளில் அனுமதியுங்கள், அல்லது நிறுத்தத்தைத் தேடுங்கள்.
Couldn’t find where you are.|找不到您的位置。|Lokasi anda tidak ditemui.|உங்கள் இடத்தைக் கண்டறிய முடியவில்லை.
Try again, or type a place.|请再试，或输入地点。|Cuba lagi, atau taip tempat.|மீண்டும் முயலுங்கள், அல்லது இடத்தைத் தட்டச்சு செய்யுங்கள்.
Try again, or search for a stop.|请再试，或查找车站。|Cuba lagi, atau cari hentian.|மீண்டும் முயலுங்கள், அல்லது நிறுத்தத்தைத் தேடுங்கள்.
You seem to be outside Singapore, so type a place instead.|您似乎不在新加坡，请输入地点。|Anda nampaknya di luar Singapura, jadi taip tempat.|நீங்கள் சிங்கப்பூருக்கு வெளியே இருப்பதாகத் தெரிகிறது; இடத்தைத் தட்டச்சு செய்யுங்கள்.
Something went wrong.|出了点问题。|Ada masalah berlaku.|ஏதோ தவறு நேர்ந்தது.
Crowded|拥挤|Sesak|கூட்டம் அதிகம்
Peak hour|高峰时段|Waktu puncak|உச்ச நேரம்
Quite busy|人较多|Agak sibuk|மிதமான கூட்டம்
Off-peak|非高峰|Luar puncak|உச்ச நேரம் அல்ல
Not crowded|不拥挤|Tidak sesak|கூட்டம் இல்லை
Checking the weather…|正在查询天气…|Menyemak cuaca…|வானிலையைச் சரிபார்க்கிறது…
For the whole trip, {}|整个行程，{1}|Untuk seluruh perjalanan, {1}|முழுப் பயணத்திற்கும், {1}
Whole trip, {}|整个行程，{1}|Seluruh perjalanan, {1}|முழுப் பயணம், {1}
Rain during this trip.|行程中会下雨。|Hujan semasa perjalanan ini.|இந்தப் பயணத்தின்போது மழை.
Take an umbrella.|请带伞。|Bawa payung.|குடை எடுத்துச் செல்லுங்கள்.
Rain is possible during this trip|行程中可能下雨|Mungkin hujan semasa perjalanan ini|இந்தப் பயணத்தின்போது மழை பெய்யலாம்
No rain expected during this trip|行程中预计不会下雨|Hujan tidak dijangka semasa perjalanan ini|இந்தப் பயணத்தின்போது மழை எதிர்பார்க்கப்படவில்லை
Couldn’t check rain for the whole trip|无法查询整个行程的雨况|Hujan tidak dapat disemak untuk seluruh perjalanan|முழுப் பயணத்திற்கும் மழையைச் சரிபார்க்க முடியவில்லை
{h} hour: {} at {} ({n}%)|{1}时段：{3}{2}（{4}%）|Jam {1}: {2} di {3} ({4}%)|{1} மணி: {3} இல் {2} ({4}%)
{h} hour: {} ({n}%)|{1}时段：{2}（{3}%）|Jam {1}: {2} ({3}%)|{1} மணி: {2} ({3}%)
{h} hour: {} at {}|{1}时段：{3}{2}|Jam {1}: {2} di {3}|{1} மணி: {3} இல் {2}
{h} hour: {}|{1}时段：{2}|Jam {1}: {2}|{1} மணி: {2}
rain|下雨|hujan|மழை
possible rain|可能下雨|mungkin hujan|மழை பெய்யலாம்
dry|无雨|kering|மழை இல்லை
no data|没有资料|tiada data|தரவு இல்லை
start|起点|permulaan|தொடக்கம்
destination|目的地|destinasi|சேருமிடம்
Start|起点|Mula|தொடக்கம்
Destination|目的地|Destinasi|சேருமிடம்
Some weather data is missing: {}|部分天气资料缺失：{1}|Sebahagian data cuaca tiada: {1}|சில வானிலைத் தரவு இல்லை: {1}
the weather service didn’t answer.|天气服务没有回应。|perkhidmatan cuaca tidak menjawab.|வானிலைச் சேவை பதிலளிக்கவில்லை.
Clear night|晴朗夜晚|Malam cerah|தெளிவான இரவு
Sunny|晴天|Cerah|வெயில்
Mostly clear|大致晴朗|Kebanyakannya cerah|பெரும்பாலும் தெளிவு
Mostly sunny|大致晴天|Kebanyakannya cerah|பெரும்பாலும் வெயில்
Partly cloudy|局部多云|Separa mendung|ஓரளவு மேகமூட்டம்
Cloudy|多云|Mendung|மேகமூட்டம்
Foggy|有雾|Berkabus|மூடுபனி
Cloudy with a light drizzle|多云有毛毛雨|Mendung dengan hujan renyai|மேகமூட்டம், இலேசான தூறல்
Rainy|下雨|Hujan|மழை
Showers|阵雨|Hujan lebat sekejap|மழைப் பொழிவு
Thunderstorm|雷雨|Ribut petir|இடியுடன் மழை
feels like {}|体感{1}|terasa seperti {1}|உணரும் வெப்பம் {1}
humidity {}|湿度{1}|kelembapan {1}|ஈரப்பதம் {1}
☀️ Sit on the {} for shade, facing forward.|☀️ 面向前方，坐{1}比较阴凉。|☀️ Duduk di sebelah {1} untuk teduh, menghadap ke hadapan.|☀️ முன்னோக்கி அமர்ந்தால், நிழலுக்கு {1} உட்காருங்கள்.
If it’s sunny, sit on the {} for shade, facing forward.|若有太阳，面向前方，坐{1}比较阴凉。|Jika cerah, duduk di sebelah {1} untuk teduh, menghadap ke hadapan.|வெயிலாக இருந்தால், முன்னோக்கி அமரும்போது நிழலுக்கு {1} உட்காருங்கள்.
☀️ The sun switches sides on this ride, so neither side stays shady.|☀️ 途中太阳会换边，两边都不会一直阴凉。|☀️ Matahari bertukar sisi dalam perjalanan ini, jadi tiada sisi yang sentiasa teduh.|☀️ இந்தப் பயணத்தில் வெயில் பக்கம் மாறும்; எந்தப் பக்கமும் முழுக்க நிழலாக இருக்காது.
If it’s sunny, the sun switches sides on this ride, so neither side stays shady.|若有太阳，途中会换边，两边都不会一直阴凉。|Jika cerah, matahari bertukar sisi, jadi tiada sisi yang sentiasa teduh.|வெயிலாக இருந்தால், வெயில் பக்கம் மாறும்; எந்தப் பக்கமும் முழுக்க நிழலாக இருக்காது.
☀️ The sun comes through the {} windows, facing forward.|☀️ 面向前方，太阳从{1}车窗照进来。|☀️ Matahari masuk dari tingkap {1}, menghadap ke hadapan.|☀️ முன்னோக்கிப் பார்க்கும்போது, {1} ஜன்னல்கள் வழியே வெயில் வரும்.
If it’s sunny, the sun comes through the {} windows, facing forward.|若有太阳，面向前方时会从{1}车窗照进来。|Jika cerah, matahari masuk dari tingkap {1}, menghadap ke hadapan.|வெயிலாக இருந்தால், முன்னோக்கிப் பார்க்கும்போது {1} ஜன்னல்கள் வழியே வரும்.
On the {} bench it’s behind you; on the {} bench it’s in your face.|坐{1}长椅，太阳在背后；坐{2}长椅，太阳照脸。|Di bangku {1} ia di belakang anda; di bangku {2} ia di muka anda.|{1} இருக்கையில் வெயில் முதுகில் படும்; {2} இருக்கையில் முகத்தில் படும்.
The {} side is likely cooler.|{1}可能比较凉快。|Sebelah {1} mungkin lebih sejuk.|{1} சற்றுக் குளிர்ச்சியாக இருக்கலாம்.
Checked at {h}|查询于{1}|Disemak pada {1}|சரிபார்த்த நேரம் {1}
Checked at {h} ({n} min ago)|查询于{1}（{2}分钟前）|Disemak pada {1} ({2} min lalu)|சரிபார்த்த நேரம் {1} ({2} நிமிடத்திற்கு முன்)
Time to leave has passed, check again.|出发时间已过，请重新查询。|Masa bertolak sudah berlalu, semak semula.|புறப்படும் நேரம் கடந்துவிட்டது, மீண்டும் சரிபாருங்கள்.
Tap a place to fill From|点一个地点填入起点|Ketik tempat untuk mengisi Dari|புறப்படும் இடத்தை நிரப்ப ஓர் இடத்தைத் தட்டுங்கள்
Tap a place to fill To|点一个地点填入终点|Ketik tempat untuk mengisi Ke|சேரும் இடத்தை நிரப்ப ஓர் இடத்தைத் தட்டுங்கள்
Tap a place to remove it, or add one below|点一个地点可删除，或在下面添加|Ketik tempat untuk membuangnya, atau tambah di bawah|நீக்க ஓர் இடத்தைத் தட்டுங்கள், அல்லது கீழே சேருங்கள்
{} removed|已删除{1}|{1} dibuang|{1} நீக்கப்பட்டது
Remove {}|删除{1}|Buang {1}|{1} ஐ நீக்கு
Type a place first.|请先输入地点。|Taip tempat dahulu.|முதலில் இடத்தைத் தட்டச்சு செய்யுங்கள்.
Use “Set home address” at the bottom of the page for home.|住家请用页面底部的“设置住家地址”。|Untuk rumah, guna “Tetapkan alamat rumah” di bawah halaman.|வீட்டிற்கு, பக்கத்தின் கீழே உள்ள “வீட்டு முகவரியை அமை” என்பதைப் பயன்படுத்துங்கள்.
My location is always in the list.|“我的位置”一直都在列表里。|Lokasi saya sentiasa ada dalam senarai.|“என் இடம்” எப்போதும் பட்டியலில் இருக்கும்.
{} is already in your places.|{1}已在您的地点里。|{1} sudah ada dalam tempat anda.|{1} ஏற்கனவே உங்கள் இடங்களில் உள்ளது.
Pick another name.|请换个名称。|Pilih nama lain.|வேறு பெயரைத் தேர்ந்தெடுங்கள்.
Couldn’t save.|无法保存。|Tidak dapat disimpan.|சேமிக்க முடியவில்லை.
Private browsing or full storage can block it.|无痕浏览或存储空间已满都可能造成。|Pelayaran peribadi atau storan penuh boleh menyekatnya.|தனிப்பட்ட உலாவல் அல்லது நிறைந்த சேமிப்பகம் அதைத் தடுக்கலாம்.
{} added.|已添加{1}。|{1} ditambah.|{1} சேர்க்கப்பட்டது.
Suggestions|建议|Cadangan|பரிந்துரைகள்
Bus stop|巴士站|Hentian bas|பேருந்து நிறுத்தம்
Near {}|{1}附近|Dekat {1}|{1} அருகில்
HDB block|组屋|Blok HDB|HDB அடுக்குமாடி
Long road, add a number if you can|这条路很长，最好加上门牌号|Jalan panjang, tambah nombor jika boleh|நீண்ட சாலை, முடிந்தால் எண்ணைச் சேர்க்கவும்
HDB blocks from|组屋资料来自|Blok HDB daripada|HDB அடுக்குமாடி தகவல்:
Live bus times at {n}|{1}车站实时巴士时间|Masa bas langsung di {1}|{1} இல் நேரடிப் பேருந்து நேரம்
Open|打开|Buka|திற
Favourite|常去地点|Kegemaran|விருப்பம்
Your places|您的地点|Tempat anda|உங்கள் இடங்கள்
Your home address or postal code|您的住家地址或邮区编号|Alamat rumah atau poskod anda|உங்கள் வீட்டு முகவரி அல்லது அஞ்சல் குறியீடு
Saved only on this device.|只保存在这台设备上。|Disimpan pada peranti ini sahaja.|இந்தச் சாதனத்தில் மட்டும் சேமிக்கப்படும்.
Then type “home” in either box.|之后在任一栏输入“家”即可。|Kemudian taip “rumah” dalam mana-mana kotak.|பிறகு எந்தப் பெட்டியிலும் “வீடு” என்று தட்டச்சு செய்யுங்கள்.
Enter a real address or postal code.|请输入真实地址或邮区编号。|Masukkan alamat atau poskod sebenar.|உண்மையான முகவரி அல்லது அஞ்சல் குறியீட்டை உள்ளிடுங்கள்.
Home saved on this device.|住家地址已保存在这台设备上。|Alamat rumah disimpan pada peranti ini.|வீட்டு முகவரி இந்தச் சாதனத்தில் சேமிக்கப்பட்டது.
Home address removed.|住家地址已删除。|Alamat rumah dibuang.|வீட்டு முகவரி நீக்கப்பட்டது.
Find a bus stop|查找巴士站|Cari hentian bas|பேருந்து நிறுத்தத்தைத் தேடு
Stop, road or postal code|车站、路名或邮区编号|Hentian, jalan atau poskod|நிறுத்தம், சாலை, அஞ்சல் எண்
Clear search|清除搜索|Kosongkan carian|தேடலை அழி
Stops near me|附近的车站|Hentian berdekatan|அருகிலுள்ள நிறுத்தங்கள்
Saved stops|已保存的车站|Hentian disimpan|சேமித்த நிறுத்தங்கள்
No saved stops yet.|还没有保存的车站。|Belum ada hentian disimpan.|இன்னும் சேமித்த நிறுத்தங்கள் இல்லை.
Find a stop, then tap Save to keep it here with its live times.|找到车站后点“保存”，这里就会显示实时时间。|Cari hentian, kemudian ketik Simpan untuk menyimpannya di sini bersama masa langsung.|நிறுத்தத்தைத் தேடி, நேரடி நேரத்துடன் இங்கே வைக்க “சேமி” என்பதைத் தட்டுங்கள்.
All stops|所有车站|Semua hentian|எல்லா நிறுத்தங்கள்
Refresh|刷新|Muat semula|புதுப்பி
~ means a timetable time, not a tracked bus.|~ 表示时间表时间，不是实时追踪。|~ bermaksud masa jadual, bukan bas yang dijejaki.|~ என்பது கால அட்டவணை நேரம், கண்காணிக்கப்படும் பேருந்து அல்ல.
Seats, Standing and Nearly full show how crowded each bus is.|“有座位”、“可站立”和“快满了”表示巴士拥挤程度。|Ada tempat duduk, Berdiri dan Hampir penuh menunjukkan kesesakan setiap bas.|இருக்கை உண்டு, நிற்க இடம், ஏறக்குறைய நிறைவு ஆகியவை கூட்ட அளவைக் காட்டும்.
Start a trip here|从这里出发|Mula perjalanan di sini|இங்கிருந்து பயணத்தைத் தொடங்கு
Go to this stop|去这个车站|Pergi ke hentian ini|இந்த நிறுத்தத்திற்குச் செல்
LTA didn’t answer.|陆交局没有回应。|LTA tidak menjawab.|LTA பதிலளிக்கவில்லை.
Live bus times are off.|实时巴士时间已关闭。|Masa bas langsung dimatikan.|நேரடிப் பேருந்து நேரம் முடக்கப்பட்டுள்ளது.
Couldn’t find postal code {n}.|找不到邮区编号{1}。|Poskod {1} tidak ditemui.|அஞ்சல் குறியீடு {1} கிடைக்கவில்லை.
Check the number.|请检查号码。|Semak nombornya.|எண்ணைச் சரிபாருங்கள்.
Too many postal code searches for now.|邮区编号查询太多次了。|Terlalu banyak carian poskod buat masa ini.|இப்போதைக்கு அஞ்சல் குறியீட்டுத் தேடல்கள் அதிகம்.
Try again later, or search by stop name or road.|请稍后再试，或用站名、路名查找。|Cuba lagi nanti, atau cari mengikut nama hentian atau jalan.|பின்னர் முயலுங்கள், அல்லது நிறுத்தப் பெயர், சாலை மூலம் தேடுங்கள்.
Couldn’t look up that postal code.|无法查询该邮区编号。|Poskod itu tidak dapat dicari.|அந்த அஞ்சல் குறியீட்டைத் தேட முடியவில்லை.
Try again, or search by stop name or road.|请再试，或用站名、路名查找。|Cuba lagi, atau cari mengikut nama hentian atau jalan.|மீண்டும் முயலுங்கள், அல்லது நிறுத்தப் பெயர், சாலை மூலம் தேடுங்கள்.
Finding stops near {n}…|正在查找{1}附近的车站…|Mencari hentian berdekatan {1}…|{1} அருகே நிறுத்தங்களைத் தேடுகிறது…
Bus stops near {n}|{1}附近的巴士站|Hentian bas berdekatan {1}|{1} அருகே பேருந்து நிறுத்தங்கள்
No bus stops within 1 km of {n}|{1}一公里内没有巴士站|Tiada hentian bas dalam 1 km dari {1}|{1} இலிருந்து 1 கி.மீ. க்குள் பேருந்து நிறுத்தம் இல்லை
No bus stops within 1 km of you|您一公里内没有巴士站|Tiada hentian bas dalam 1 km dari anda|உங்களிடமிருந்து 1 கி.மீ. க்குள் பேருந்து நிறுத்தம் இல்லை
Finding stops…|正在查找车站…|Mencari hentian…|நிறுத்தங்களைத் தேடுகிறது…
Bus stops|巴士站|Hentian bas|பேருந்து நிறுத்தங்கள்
Nearest bus stops|最近的巴士站|Hentian bas terdekat|மிக அருகிலுள்ள பேருந்து நிறுத்தங்கள்
No bus stop matches “{}”|没有符合“{1}”的巴士站|Tiada hentian bas sepadan dengan “{1}”|“{1}” உடன் பொருந்தும் நிறுத்தம் இல்லை
about {} away|约{1}外|kira-kira {1} dari sini|சுமார் {1} தொலைவு
{} away|{1}外|{1} dari sini|{1} தொலைவு
Now|现在|Sekarang|இப்போது
No buses due right now|暂时没有巴士|Tiada bas sekarang|இப்போது பேருந்து இல்லை
No live times|没有实时时间|Tiada masa langsung|நேரடி நேரம் இல்லை
Checking live times…|正在查询实时时间…|Menyemak masa langsung…|நேரடி நேரத்தைச் சரிபார்க்கிறது…
Updated {h}|更新于{1}|Dikemas kini {1}|புதுப்பித்த நேரம் {1}
Paused, tap Refresh.|已暂停，请点“刷新”。|Dijeda, ketik Muat semula.|நிறுத்தப்பட்டது, “புதுப்பி” என்பதைத் தட்டுங்கள்.
These times are out of date.|这些时间已过时。|Masa ini sudah lapuk.|இந்த நேரங்கள் பழையவை.
Tap Refresh.|请点“刷新”。|Ketik Muat semula.|“புதுப்பி” என்பதைத் தட்டுங்கள்.
LTA lists no buses here right now.|陆交局显示这里暂时没有巴士。|LTA tiada senarai bas di sini sekarang.|இங்கே இப்போது பேருந்து இல்லை என LTA காட்டுகிறது.
Services may have stopped for the night.|末班车可能已过。|Perkhidmatan mungkin sudah tamat untuk malam ini.|இன்றிரவு சேவைகள் முடிந்திருக்கலாம்.
Seats|有座位|Ada tempat duduk|இருக்கை உண்டு
Standing|可站立|Berdiri|நிற்க இடம்
Nearly full|快满了|Hampir penuh|ஏறக்குறைய நிறைவு
The drawing shows a single deck, double deck or bendy bus.|图标表示单层、双层或铰接巴士。|Lukisan menunjukkan bas satu tingkat, dua tingkat atau bas bersambung.|படம் ஒற்றைத் தளம், இரட்டைத் தளம் அல்லது இணைப்புப் பேருந்தைக் காட்டுகிறது.
Single deck|单层巴士|Satu tingkat|ஒற்றைத் தளம்
Double deck|双层巴士|Dua tingkat|இரட்டைத் தளம்
Bendy bus|铰接巴士|Bas bersambung|இணைப்புப் பேருந்து
Load unknown|拥挤程度不明|Kesesakan tidak diketahui|கூட்ட அளவு தெரியவில்லை
No estimate right now|暂时没有预计时间|Tiada anggaran sekarang|இப்போது மதிப்பீடு இல்லை
There is no bus stop {n}.|没有{1}这个巴士站。|Tiada hentian bas {1}.|{1} என்ற பேருந்து நிறுத்தம் இல்லை.
You can save up to {n} stops.|最多可保存{1}个车站。|Anda boleh menyimpan sehingga {1} hentian.|அதிகபட்சம் {1} நிறுத்தங்களைச் சேமிக்கலாம்.
Open a saved one and tap Saved to remove it first.|请先打开已保存的车站，点“已保存”来删除。|Buka hentian yang disimpan dan ketik Disimpan untuk membuangnya dahulu.|முதலில் சேமித்த ஒன்றைத் திறந்து, நீக்க “சேமிக்கப்பட்டது” என்பதைத் தட்டுங்கள்.
This browser wouldn’t save the stop.|这个浏览器无法保存车站。|Pelayar ini tidak dapat menyimpan hentian.|இந்த உலாவியால் நிறுத்தத்தைச் சேமிக்க முடியவில்லை.
Removed from saved stops|已从保存的车站中删除|Dibuang daripada hentian disimpan|சேமித்த நிறுத்தங்களிலிருந்து நீக்கப்பட்டது
Saved on this device|已保存在这台设备上|Disimpan pada peranti ini|இந்தச் சாதனத்தில் சேமிக்கப்பட்டது
Couldn’t get the list of bus stops.|无法获取巴士站列表。|Senarai hentian bas tidak dapat diperoleh.|பேருந்து நிறுத்தப் பட்டியலைப் பெற முடியவில்லை.
Find a station|查找车站|Cari stesen|நிலையத்தைத் தேடு
Station name|站名（英文）|Nama stesen|நிலையப் பெயர் (ஆங்கிலத்தில்)
Loading the map…|正在加载地图…|Memuatkan peta…|வரைபடத்தை ஏற்றுகிறது…
The map couldn’t load.|地图无法加载。|Peta tidak dapat dimuatkan.|வரைபடத்தை ஏற்ற முடியவில்லை.
Check your connection, then open this page again.|请检查网络，再重新打开本页。|Semak sambungan anda, kemudian buka halaman ini semula.|இணைப்பைச் சரிபார்த்து, இந்தப் பக்கத்தை மீண்டும் திறக்கவும்.
No station matches “{}”|没有符合“{1}”的车站|Tiada stesen sepadan dengan “{1}”|“{1}” உடன் பொருந்தும் நிலையம் இல்லை
Start here|从这里出发|Mula di sini|இங்கிருந்து புறப்படு
Go here|去这里|Pergi ke sini|இங்கே செல்
No map for this route|这条路线没有地图|Tiada peta untuk laluan ini|இந்த வழிக்கு வரைபடம் இல்லை
Tap the|点网址旁的|Ketik|இணைய முகவரிக்கு அருகிலுள்ள
lines|三条线|tiga garis|கோடுகள்
or|或|atau|அல்லது
by the web address, then|，再点|di sebelah alamat web, kemudian|ஐத் தட்டி, பிறகு
Share|分享|Kongsi|பகிர்
. Can’t see them? Tap the address once.|。看不到？先点一下网址。|. Tidak nampak? Ketik alamat sekali.|. தெரியவில்லையா? முகவரியை ஒருமுறை தட்டுங்கள்.
Tap|点|Ketik|தட்டுங்கள்:
View More|查看更多|Lihat Lagi|மேலும் காண்க
, then|，再点|, kemudian|, பிறகு
Add|添加|Tambah|சேர்
. Keep|。让|. Biarkan|. இதை இயக்கத்திலேயே வையுங்கள்:
Open as Web App|作为网页应用打开|Buka sebagai App Web|வலைச் செயலியாகத் திற
on.|保持开启。|dihidupkan.|.
Older iPhone? Tap|较旧的 iPhone？点底部的|iPhone lama? Ketik|பழைய iPhone? கீழே உள்ள இதைத் தட்டுங்கள்:
at the bottom, then scroll down.|，再往下滑。|di bawah, kemudian tatal ke bawah.|, பிறகு கீழே உருட்டுங்கள்.
Use Safari, not the browser inside Instagram or Telegram.|请用 Safari，不要用 Instagram 或 Telegram 内的浏览器。|Guna Safari, bukan pelayar dalam Instagram atau Telegram.|Safari-ஐப் பயன்படுத்துங்கள்; Instagram அல்லது Telegram-இல் உள்ள உலாவியை அல்ல.
Add favourite places after installing, as ones saved here may not carry over.|请安装后再添加常去地点，这里保存的可能不会带过去。|Tambah tempat kegemaran selepas memasang, kerana yang disimpan di sini mungkin tidak dibawa bersama.|நிறுவிய பிறகு விருப்பமான இடங்களைச் சேருங்கள்; இங்கே சேமித்தவை அங்கே வராமல் போகலாம்.
Got it|知道了|Faham|புரிந்தது
Add a screenshot (optional)|添加截图（可不填）|Tambah tangkapan skrin (tidak wajib)|திரைப்பிடிப்பைச் சேர்க்கவும் (விருப்பம்)
Remove screenshot|移除截图|Buang tangkapan skrin|திரைப்பிடிப்பை நீக்கு
Check that it doesn’t show your address or messages.|请确认截图没有显示您的地址或消息。|Pastikan ia tidak menunjukkan alamat atau mesej anda.|அதில் உங்கள் முகவரி அல்லது செய்திகள் தெரியவில்லை என்பதைச் சரிபார்க்கவும்.
That picture couldn’t be read. Try another, or remove it.|无法读取这张图片。请换一张，或移除它。|Gambar itu tidak dapat dibaca. Cuba gambar lain, atau buang.|அந்தப் படத்தைப் படிக்க முடியவில்லை. வேறொன்றை முயலுங்கள், அல்லது நீக்குங்கள்.
Send feedback|发送反馈|Hantar maklum balas|கருத்து அனுப்பு
What went wrong, or what would help?|哪里出了问题，或什么会有帮助？|Apa yang tidak kena, atau apa yang boleh membantu?|என்ன தவறு நடந்தது, அல்லது எது உதவும்?
Don’t include your name, phone number or address.|请不要填写姓名、电话号码或地址。|Jangan masukkan nama, nombor telefon atau alamat anda.|உங்கள் பெயர், தொலைபேசி எண் அல்லது முகவரியைச் சேர்க்க வேண்டாம்.
Send|发送|Hantar|அனுப்பு
Write a few words first.|请先写几个字。|Tulis beberapa patah perkataan dahulu.|முதலில் சில சொற்கள் எழுதுங்கள்.
Sending…|正在发送…|Menghantar…|அனுப்புகிறது…
Thanks! Your feedback was sent.|谢谢！您的反馈已发送。|Terima kasih! Maklum balas anda telah dihantar.|நன்றி! உங்கள் கருத்து அனுப்பப்பட்டது.
Too many messages today. Try again tomorrow.|今天发送的消息太多了，请明天再试。|Terlalu banyak mesej hari ini. Cuba lagi esok.|இன்று அதிகமான செய்திகள். நாளை மீண்டும் முயலுங்கள்.
Couldn’t send. Check your connection and try again.|无法发送。请检查网络后再试。|Tidak dapat dihantar. Semak sambungan anda dan cuba lagi.|அனுப்ப முடியவில்லை. இணைப்பைச் சரிபார்த்து மீண்டும் முயலுங்கள்.
{} in the {}.|{1}在{2}方。|{1} di {2}.|{2} திசையில் {1}.
Streets could not load, so this shows the route shape only.|街道无法加载，只显示路线形状。|Jalan tidak dapat dimuatkan, jadi hanya bentuk laluan ditunjukkan.|தெருக்களை ஏற்ற முடியவில்லை, எனவே வழியின் வடிவம் மட்டும் காட்டப்படுகிறது.
Map of Singapore’s MRT and LRT lines.|新加坡地铁和轻轨路线图。|Peta laluan MRT dan LRT Singapura.|சிங்கப்பூரின் MRT, LRT தடங்களின் வரைபடம்.
Use the search box to find a station.|请用搜索栏查找车站。|Guna kotak carian untuk mencari stesen.|நிலையத்தைக் கண்டறிய தேடல் பெட்டியைப் பயன்படுத்துங்கள்.
Shows stations open now.|只显示已开放的车站。|Menunjukkan stesen yang dibuka sekarang.|இப்போது திறந்துள்ள நிலையங்களைக் காட்டுகிறது.
~{n} min|~{1}分钟|~{1} min|~{1} நிமிடம்
Live bus times from|实时巴士时间来自|Masa bas langsung daripada|நேரடிப் பேருந்து நேரம்:
. Searches and your location stay on this device, except postal codes, which Google looks up.|。您的搜索和位置只留在这台设备上，但邮区编号会交给谷歌查询。|. Carian dan lokasi anda kekal pada peranti ini, kecuali poskod, yang dicari oleh Google.|. உங்கள் தேடல்களும் இருப்பிடமும் இந்தச் சாதனத்திலேயே இருக்கும்; அஞ்சல் குறியீடுகளை மட்டும் Google தேடும்.
Language|语言|Bahasa|மொழி
`;
const COLUMN={zh:1,ms:2,ta:3},exact=new Map(),shapes=[],done=new Map();
for(const line of WORDS.trim().split('\n')){
 const row=line.split('|');if(!/\{|\(s\)/.test(row[0])){exact.set(row[0],row);continue}
 const re=row[0].split(/(\{[nh]?\}|\(s\))/).map(x=>({'{}':'(.+?)','{n}':'(\\d+)','{h}':'(\\d\\d:\\d\\d(?::\\d\\d)?)','(s)':'s?'})[x]??x.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('');
 shapes.push({row,re:new RegExp('^'+re+'$'),size:row[0].replace(/\{.?\}/g,'').length});
}
// The most exact wording wins.
shapes.sort((a,b)=>b.size-a.size);
// Splits into sentences, but not after the short forms in road names, such as "St. Andrew's".
const sentences=s=>{const out=[];let from=0;for(const m of s.matchAll(/[.!?…]\s+(?=[A-Z0-9~☀])/g)){if(m[0][0]==='.'&&/(?:^|[\s(])(?:St|Dr|Mt|Rd|Ave|Opp|Blk|Bt|No|[A-Z])$/.test(s.slice(from,m.index)))continue;out.push(s.slice(from,m.index+1));from=m.index+m[0].length}out.push(s.slice(from));return out};
function whole(s,c){
 const hit=exact.get(s);if(hit)return hit[c];
 for(const{row,re}of shapes){const m=re.exec(s);if(m&&!m.slice(1).some(x=>x.includes(' · ')||sentences(x).length>1))return row[c].replace(/\{(\d)\}/g,(_,i)=>say(m[i],c))}
 return null;
}
const parts=(s,by,c)=>{const p=s.split(by);if(p.length<2)return null;const t=p.map(x=>say(x,c));return t.some((x,i)=>x!==p[i])?t.join(by):null};
function say(s,c){
 const one=whole(s,c);if(one!==null)return one;
 const p=sentences(s);if(p.length<2)return parts(s,' · ',c)??parts(s,', ',c)??s;
 // Some wordings are more than one sentence, so the longest run is tried first.
 const out=[];for(let i=0;i<p.length;){let j=p.length,t=null;for(;j>i+1;j--)if((t=whole(p.slice(i,j).join(' '),c))!==null)break;out.push(t??say(p[i],c));i=j}
 return out.join(c===1&&out.every(x=>/[。？！]$/.test(x))?'':' ');
}
Shell.t=s=>{
 const c=COLUMN[Shell.lang];if(!c||typeof s!=='string'||!/[A-Za-z]/.test(s))return s;
 const key=c+s;let t=done.get(key);
 if(t===undefined){const[,a,mid,z]=s.match(/^(\s*)([^]*?)(\s*)$/);t=a+say(mid,c)+z;if(done.size>3000)done.clear();done.set(key,t)}
 return t;
};

// ---- The page. Remembers the English under every swap, so the language can be changed again at any time.
const ATTRS=['placeholder','aria-label'],was=new WeakMap();
const swap=(key,store,now,set)=>{let r=store.get(key);if(!r||now!==r.out)store.set(key,r={src:now});const out=Shell.t(r.src);r.out=out;if(out!==now)set(out)};
// Station names drawn on the MRT map are left alone too: "one-north" is written there as two words.
const skip=e=>!e||e.closest('[translate=no],[data-s],script,style');
const words=n=>{if(!skip(n.parentElement))swap(n,was,n.data,t=>{n.data=t})};
const names=e=>{if(skip(e))return;let m=was.get(e);if(!m)was.set(e,m=new Map());for(const a of ATTRS)if(e.hasAttribute(a))swap(a,m,e.getAttribute(a),t=>e.setAttribute(a,t))};
const tree=n=>{
 if(n.nodeType===3)return words(n);if(n.nodeType!==1)return;
 names(n);const w=document.createTreeWalker(n,5);for(let x;x=w.nextNode();)x.nodeType===3?words(x):names(x);
};
let watching=false;
Shell.translate=()=>{
 tree(document.body);if(watching)return;watching=true;
 new MutationObserver(list=>{for(const m of list)m.type==='childList'?m.addedNodes.forEach(tree):m.type==='attributes'?names(m.target):words(m.target)})
  .observe(document.body,{subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:ATTRS});
};
if(Shell.lang!=='en')Shell.translate();
}
