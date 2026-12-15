using JyotishKalash.Domain.Astrology;

namespace JyotishKalash.Application.Horoscopes;

/// <summary>
/// Phrase banks of the offline writer. Each entry is an English line and its Hindi twin. Banks indexed by
/// <see cref="TransitNature"/> hold favourable, neutral and challenging lines in that order.
/// Placeholders: {G}/{g} graha (capitalised/lower-case article), {ord} house ordinal, {theme}/{Theme} the house's
/// life area, {when} today / this month / this year.
/// </summary>
public sealed partial class OfflineTextGenerator
{
    private static readonly string[] ThemeEn =
    [
        "self, health and confidence",
        "family, speech and savings",
        "courage, siblings and short trips",
        "home, mother and peace of mind",
        "children, studies and creativity",
        "daily work and routines",
        "partner and partnerships",
        "hidden matters and sudden changes",
        "luck, elders and faith",
        "work and reputation",
        "gains and friends",
        "expenses, rest and travel",
    ];

    private static readonly string[] ThemeHi =
    [
        "स्वयं, सेहत और आत्मविश्वास",
        "परिवार, वाणी और बचत",
        "साहस, भाई-बहन और छोटी यात्राओं",
        "घर, माता और मन की शांति",
        "संतान, पढ़ाई और रचनात्मकता",
        "रोज़ के काम और दिनचर्या",
        "जीवनसाथी और साझेदारी",
        "छिपे मामलों और अचानक बदलाव",
        "भाग्य, बड़ों और आस्था",
        "काम और प्रतिष्ठा",
        "लाभ और मित्रों",
        "खर्च, आराम और यात्रा",
    ];

    private static readonly string[] HindiMonths =
        ["जनवरी", "फ़रवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"];

    /// <summary>Daily opening line, from the Moon's house.</summary>
    private static readonly (string En, string Hi)[][] MoonBank =
    [
        [
            ("With the Moon in your {ord} house, matters of {theme} bring good news today.", "चंद्रमा आपके {ord} भाव में है, आज {theme} से जुड़ी अच्छी खबर मिल सकती है।"),
            ("The Moon lights up your {ord} house, so {theme} go smoothly today.", "चंद्रमा आपके {ord} भाव को रोशन कर रहा है, आज {theme} के मामले आसानी से बनेंगे।"),
            ("The Moon in your {ord} house favours {theme}; a good day to act.", "चंद्रमा {ord} भाव में {theme} के लिए अनुकूल है; आज कदम उठाने का अच्छा दिन है।"),
        ],
        [
            ("The Moon passes through your {ord} house, keeping {theme} in focus today.", "चंद्रमा आपके {ord} भाव से गुज़र रहा है, आज {theme} पर ध्यान रहेगा।"),
            ("Today the Moon sits in your {ord} house; give some time to {theme}.", "आज चंद्रमा आपके {ord} भाव में है; {theme} को थोड़ा समय दें।"),
            ("With the Moon in your {ord} house, it is a steady day for {theme}.", "चंद्रमा {ord} भाव में है, {theme} के लिए दिन स्थिर रहेगा।"),
        ],
        [
            ("The Moon in your {ord} house can make {theme} feel heavy today; take things slowly.", "चंद्रमा {ord} भाव में होने से आज {theme} को लेकर मन भारी हो सकता है; धीरे चलें।"),
            ("With the Moon in your {ord} house, {theme} may need extra patience today.", "चंद्रमा आपके {ord} भाव में है, आज {theme} में अधिक धैर्य चाहिए।"),
            ("The Moon moves through your {ord} house, so avoid quick decisions about {theme}.", "चंद्रमा आपके {ord} भाव से गुज़र रहा है, इसलिए {theme} पर जल्दबाज़ी में फ़ैसला न लें।"),
        ],
    ];

    /// <summary>Monthly opening line, from the Sun's house.</summary>
    private static readonly (string En, string Hi)[] SunMonthBank =
    [
        ("The Sun in your {ord} house sets the tone this month, with {theme} in focus.", "इस महीने सूर्य आपके {ord} भाव में हैं, {theme} पर ध्यान रहेगा।"),
        ("This month the Sun moves through your {ord} house, bringing {theme} to the front.", "इस महीने सूर्य {ord} भाव से गुज़रते हुए {theme} को आगे लाएँगे।"),
        ("With the Sun in your {ord} house, much of this month turns around {theme}.", "सूर्य आपके {ord} भाव में हैं, इस महीने का बड़ा हिस्सा {theme} के इर्द-गिर्द रहेगा।"),
    ];

    /// <summary>Yearly opening lines for Jupiter and Saturn.</summary>
    private static readonly (string En, string Hi)[][] SlowYearBank =
    [
        [
            ("{G} in your {ord} house supports {theme} this year.", "इस वर्ष {g} आपके {ord} भाव में होकर {theme} में साथ देंगे।"),
            ("This year {g} sits well in your {ord} house, opening doors in {theme}.", "इस वर्ष {g} {ord} भाव में शुभ हैं, {theme} में नए रास्ते खुलेंगे।"),
        ],
        [
            ("{G} in your {ord} house keeps {theme} steady this year.", "इस वर्ष {g} {ord} भाव में रहकर {theme} को स्थिर रखेंगे।"),
            ("This year {g} moves through your {ord} house; give {theme} regular attention.", "इस वर्ष {g} आपके {ord} भाव में हैं; {theme} पर नियमित ध्यान दें।"),
        ],
        [
            ("{G} in your {ord} house asks for patience with {theme} this year.", "इस वर्ष {g} {ord} भाव में होने से {theme} में धैर्य रखना होगा।"),
            ("This year {g} tests {theme} from your {ord} house; slow, honest effort works best.", "इस वर्ष {g} {ord} भाव से {theme} की परीक्षा लेंगे; धीमी और ईमानदार मेहनत सबसे अच्छी रहेगी।"),
        ],
    ];

    private static readonly (string En, string Hi)[] GoodPlacementBank =
    [
        ("{G} in your {ord} house supports {theme}.", "{g} आपके {ord} भाव में होकर {theme} में साथ दे रहे हैं।"),
        ("Help with {theme} comes from {g} in your {ord} house.", "{ord} भाव में बैठे {g} से {theme} में मदद मिलेगी।"),
        ("{G} sits well in your {ord} house, a plus for {theme}.", "{g} {ord} भाव में शुभ हैं, {theme} के लिए अच्छा संकेत।"),
    ];

    private static readonly (string En, string Hi)[] HardPlacementBank =
    [
        ("{G} in your {ord} house asks for care with {theme}.", "{g} {ord} भाव में हैं, {theme} में सावधानी रखें।"),
        ("With {g} in your {ord} house, go slowly with {theme}.", "{g} आपके {ord} भाव में हैं, {theme} में धीरे चलें।"),
        ("{G} in your {ord} house can test your patience with {theme}.", "{ord} भाव में {g} {theme} में धैर्य की परीक्षा ले सकते हैं।"),
    ];

    private static readonly (string En, string Hi)[][] LoveBank =
    [
        [
            ("Love feels easy {when}; a kind word goes a long way.", "{when} प्रेम संबंधों में सहजता रहेगी; एक मीठी बात दूर तक जाएगी।"),
            ("{G} in your {ord} house brings warmth to relationships.", "{g} आपके {ord} भाव में हैं, रिश्तों में गर्माहट रहेगी।"),
            ("Plan some time with your partner {when}; it will be well received.", "{when} जीवनसाथी के साथ समय बिताने की योजना बनाएँ, उन्हें अच्छा लगेगा।"),
            ("Singles may meet someone special through friends or family.", "अविवाहित लोगों की मुलाक़ात मित्रों या परिवार के ज़रिए किसी ख़ास से हो सकती है।"),
            ("An old misunderstanding clears up with a simple, honest talk.", "एक सीधी और सच्ची बातचीत से पुरानी गलतफ़हमी दूर होगी।"),
        ],
        [
            ("Relationships stay steady {when}; listen more than you speak.", "{when} रिश्ते स्थिर रहेंगे; बोलने से ज़्यादा सुनें।"),
            ("Small gestures matter more than big plans in love {when}.", "{when} प्रेम में बड़ी योजनाओं से ज़्यादा छोटी बातें मायने रखेंगी।"),
            ("Keep expectations simple and enjoy quiet time together.", "उम्मीदें सरल रखें और साथ में शांत समय का आनंद लें।"),
            ("A call to an old friend or relative can lift your mood.", "किसी पुराने मित्र या रिश्तेदार से बात करके मन हल्का होगा।"),
            ("Share your plans with your partner before you decide.", "कोई फ़ैसला लेने से पहले जीवनसाथी से अपनी बात साझा करें।"),
        ],
        [
            ("Choose your words carefully with loved ones {when}.", "{when} अपनों से बात करते समय शब्दों का ध्यान रखें।"),
            ("{G} in your {ord} house can bring small misunderstandings; stay patient.", "{g} आपके {ord} भाव में होने से छोटी गलतफ़हमियाँ हो सकती हैं; धैर्य रखें।"),
            ("Avoid reopening old arguments; a calm tone keeps the peace.", "पुरानी बहस न छेड़ें; शांत लहजा रिश्तों में शांति रखेगा।"),
            ("Give your partner some space if moods run high.", "अगर मन खिन्न हो तो जीवनसाथी को थोड़ा समय और जगह दें।"),
            ("Don't take a passing remark to heart.", "किसी की कही छोटी बात को दिल पर न लें।"),
        ],
    ];

    private static readonly (string En, string Hi)[][] CareerBank =
    [
        [
            ("Work moves in your favour {when}; take up pending tasks.", "{when} कामकाज में अनुकूलता रहेगी; अधूरे काम पूरे करें।"),
            ("{G} in your {ord} house helps you present ideas clearly.", "{g} आपके {ord} भाव में हैं, आप अपनी बात साफ़ रख पाएँगे।"),
            ("Seniors notice your effort, so speak up in meetings.", "बड़े अधिकारी आपकी मेहनत पर ध्यान देंगे, बैठकों में अपनी बात रखें।"),
            ("A good time to start the task you have been putting off.", "जिस काम को टाल रहे थे, उसे शुरू करने का अच्छा समय है।"),
            ("Teamwork brings quick results {when}.", "{when} टीम के साथ मिलकर काम करने से जल्दी नतीजे मिलेंगे।"),
        ],
        [
            ("Routine work keeps you busy {when}; finish one thing at a time.", "{when} रोज़ के काम में व्यस्त रहेंगे; एक-एक काम पूरा करें।"),
            ("Stick to your plan and avoid taking on too much.", "अपनी योजना पर टिके रहें और एक साथ ज़्यादा काम न लें।"),
            ("Check the details twice before you send or sign anything.", "कुछ भेजने या हस्ताक्षर करने से पहले बारीकियाँ दोबारा देखें।"),
            ("A steady pace at work brings better results than rushing.", "काम में जल्दबाज़ी के बजाय स्थिर गति बेहतर नतीजे देगी।"),
            ("Use spare time to learn something useful for work.", "खाली समय में काम से जुड़ी कोई उपयोगी चीज़ सीखें।"),
        ],
        [
            ("{G} in your {ord} house can slow things at work; keep deadlines realistic.", "{g} आपके {ord} भाव में होने से काम की गति धीमी हो सकती है; समय-सीमा व्यावहारिक रखें।"),
            ("Avoid arguments with colleagues {when}.", "{when} सहकर्मियों से बहस से बचें।"),
            ("Double-check emails and figures before sending them.", "ईमेल और आँकड़े भेजने से पहले दोबारा जाँच लें।"),
            ("Hold big work decisions for now.", "फ़िलहाल काम से जुड़े बड़े फ़ैसले टाल दें।"),
            ("Delays are possible, but patience will pay off.", "देरी हो सकती है, पर धैर्य का फल मिलेगा।"),
        ],
    ];

    private static readonly (string En, string Hi)[][] MoneyBank =
    [
        [
            ("Money matters look good {when}; a pending payment may come in.", "{when} आर्थिक स्थिति अच्छी रहेगी; रुका हुआ पैसा मिल सकता है।"),
            ("A good time to plan savings and clear small dues.", "बचत की योजना बनाने और छोटे बकाए चुकाने का अच्छा समय है।"),
            ("Income looks steady and spending stays under control.", "आमदनी स्थिर रहेगी और खर्च काबू में रहेंगे।"),
            ("Help from family or friends can ease money matters.", "परिवार या मित्रों की मदद से पैसों से जुड़े काम आसान होंगे।"),
            ("Small gains are likely from your own effort.", "अपनी मेहनत से छोटे-छोटे लाभ मिलने के योग हैं।"),
        ],
        [
            ("Spending and income stay balanced {when}.", "{when} आमदनी और खर्च में संतुलन रहेगा।"),
            ("Stick to your budget and skip impulse buys.", "बजट पर टिके रहें और बिना सोचे ख़रीदारी न करें।"),
            ("Keep track of small expenses; they add up.", "छोटे खर्चों का हिसाब रखें, ये मिलकर बड़े हो जाते हैं।"),
            ("A fair time for routine payments and planning.", "रोज़मर्रा के भुगतान और योजना के लिए ठीक समय है।"),
            ("Avoid lending money without clear terms.", "बिना साफ़ शर्तों के पैसा उधार न दें।"),
        ],
        [
            ("Spending may rise {when}, so keep a close eye on your wallet.", "{when} खर्च बढ़ सकते हैं, इसलिए जेब पर ध्यान रखें।"),
            ("Avoid lending or borrowing for now.", "फ़िलहाल उधार लेने-देने से बचें।"),
            ("Postpone big purchases if you can.", "हो सके तो बड़ी ख़रीदारी टाल दें।"),
            ("Check bills and bank messages carefully.", "बिल और बैंक के संदेश ध्यान से देखें।"),
            ("Keep some money aside for unplanned costs.", "अचानक आने वाले खर्चों के लिए कुछ पैसा अलग रखें।"),
        ],
    ];

    private static readonly (string En, string Hi)[][] HealthBank =
    [
        [
            ("Energy stays high {when}; a good time for exercise.", "{when} ऊर्जा अच्छी रहेगी; व्यायाम के लिए अच्छा समय है।"),
            ("{G} in your {ord} house keeps you active and confident.", "{g} आपके {ord} भाव में हैं, आप सक्रिय और आत्मविश्वासी रहेंगे।"),
            ("You feel fresh, so keep up your morning routine.", "आप तरोताज़ा महसूस करेंगे, सुबह की दिनचर्या बनाए रखें।"),
            ("Good health supports your plans {when}.", "{when} अच्छी सेहत आपकी योजनाओं में साथ देगी।"),
            ("A walk outdoors will lift your mood further.", "बाहर टहलने से मन और प्रसन्न होगा।"),
        ],
        [
            ("Health stays normal {when}; drink enough water.", "{when} सेहत सामान्य रहेगी; पर्याप्त पानी पिएँ।"),
            ("Keep meals on time and sleep early.", "भोजन समय पर करें और जल्दी सोएँ।"),
            ("A short walk or some stretching keeps you fresh.", "थोड़ी सैर या स्ट्रेचिंग आपको तरोताज़ा रखेगी।"),
            ("Balance work with rest to avoid tiredness.", "थकान से बचने के लिए काम के साथ आराम भी करें।"),
            ("Light, home-cooked food suits you {when}.", "{when} हल्का, घर का बना खाना आपके लिए अच्छा रहेगा।"),
        ],
        [
            ("Drive and move with care {when}, and don't rush.", "{when} वाहन चलाते और चलते-फिरते सावधानी रखें, जल्दबाज़ी न करें।"),
            ("{G} in your {ord} house can bring tiredness or irritation; rest well.", "{g} आपके {ord} भाव में होने से थकान या चिड़चिड़ापन हो सकता है; अच्छा आराम करें।"),
            ("Avoid heavy or oily food.", "भारी और तला-भुना खाना न खाएँ।"),
            ("Take breaks from screens and sleep on time.", "स्क्रीन से ब्रेक लें और समय पर सोएँ।"),
            ("Don't ignore small aches; rest and drink water.", "छोटे-मोटे दर्द को नज़रअंदाज़ न करें; आराम करें और पानी पिएँ।"),
        ],
    ];

    /// <summary>Free, simple remedies per graha (from the house style's examples).</summary>
    private static readonly Dictionary<Planet, (string En, string Hi)[]> RemedyBank = new()
    {
        [Planet.Sun] =
        [
            ("Offer water to the rising Sun.", "उगते सूर्य को जल अर्पित करें।"),
            ("Touch the feet of your father or an elder in the morning.", "सुबह पिता या किसी बड़े के चरण स्पर्श करें।"),
        ],
        [Planet.Moon] =
        [
            ("Offer water mixed with a little milk at a Shiva temple.", "शिव मंदिर में थोड़ा दूध मिला जल चढ़ाएँ।"),
            ("Respect your mother and seek her blessing.", "माता का आदर करें और उनका आशीर्वाद लें।"),
        ],
        [Planet.Mars] =
        [
            ("Recite the Hanuman Chalisa once.", "एक बार हनुमान चालीसा का पाठ करें।"),
            ("Give red lentils to someone in need.", "किसी ज़रूरतमंद को मसूर की दाल दान करें।"),
        ],
        [Planet.Mercury] =
        [
            ("Feed green grass to a cow.", "गाय को हरा चारा खिलाएँ।"),
            ("Chant 'Om Budhaya Namah' 11 times.", "'ॐ बुधाय नमः' का 11 बार जाप करें।"),
        ],
        [Planet.Jupiter] =
        [
            ("Offer yellow sweets at a temple.", "मंदिर में पीली मिठाई चढ़ाएँ।"),
            ("Seek the blessing of a teacher or an elder.", "किसी शिक्षक या बड़े का आशीर्वाद लें।"),
        ],
        [Planet.Venus] =
        [
            ("Offer white flowers to Goddess Lakshmi.", "माँ लक्ष्मी को सफ़ेद फूल चढ़ाएँ।"),
            ("Give rice or sugar to someone in need.", "किसी ज़रूरतमंद को चावल या चीनी दान करें।"),
        ],
        [Planet.Saturn] =
        [
            ("Light a mustard-oil lamp under a peepal tree in the evening.", "शाम को पीपल के नीचे सरसों के तेल का दीपक जलाएँ।"),
            ("Help a worker or an elderly person in need.", "किसी मेहनतकश या ज़रूरतमंद बुज़ुर्ग की मदद करें।"),
        ],
        [Planet.Rahu] =
        [
            ("Feed a stray dog.", "किसी बेसहारा कुत्ते को रोटी खिलाएँ।"),
            ("Chant 'Om Rahave Namah' 18 times.", "'ॐ राहवे नमः' का 18 बार जाप करें।"),
        ],
        [Planet.Ketu] =
        [
            ("Feed birds in the morning.", "सुबह पक्षियों को दाना डालें।"),
            ("Chant 'Om Ganeshaya Namah' before you start work.", "काम शुरू करने से पहले 'ॐ गणेशाय नमः' का जाप करें।"),
        ],
    };

    /// <summary>The traditional remedies kept for <paramref name="graha"/>, in <paramref name="language"/>.</summary>
    public static IReadOnlyList<string> RemediesFor(Planet graha, ContentLanguage language) =>
        RemedyBank[graha].Select(r => language == ContentLanguage.Hi ? r.Hi : r.En).ToList();

    /// <summary>Short general tips, added only when a section is under its minimum length.</summary>
    private static readonly (string En, string Hi)[] TipBank =
    [
        ("Keep your plans simple.", "योजनाएँ सरल रखें।"),
        ("Trust steady effort.", "लगातार मेहनत पर भरोसा रखें।"),
        ("A calm mind helps.", "शांत मन से काम लें।"),
        ("Small steps count.", "छोटे कदम भी मायने रखते हैं।"),
        ("Stay gentle in your words.", "बोलचाल में नरमी रखें।"),
        ("Keep your routine regular.", "दिनचर्या नियमित रखें।"),
        ("Make time for family.", "परिवार के लिए समय निकालें।"),
        ("Rest well at night.", "रात को अच्छी नींद लें।"),
    ];

    private static readonly (string En, string Hi)[] QuietQuarterBank =
    [
        ("A steady period; build on what you started earlier.", "स्थिर समय रहेगा; पहले शुरू किए कामों को आगे बढ़ाएँ।"),
        ("No major shifts, so it is a good stretch for routine and savings.", "कोई बड़ा बदलाव नहीं, इसलिए दिनचर्या और बचत के लिए अच्छा समय है।"),
        ("A calm stretch for family time and finishing pending work.", "परिवार के साथ समय और अधूरे काम पूरे करने का शांत समय।"),
        ("Keep a steady pace and review your goals.", "स्थिर गति रखें और अपने लक्ष्यों को दोबारा देखें।"),
    ];
}
