export const guideContent = {
  en: {
    title: 'User Guidelines', subtitle: 'Choose a section for quick instructions.', close: 'Close', navigation: 'Guide categories',
    sections: [
      { title: 'File Input', heading: '01 · Import and inspect data', intro: 'Upload and preview your data.', topics: [
        ['All Sites file', "Click or drop CSV, TSV, Excel, TXT, KML, KMZ, SHP or TAB files. Include GIS companion files together or in a ZIP."],
        ['Spreadsheet preparation', "One row per cell. Include site, cell, latitude, longitude and azimuth (decimal degrees for coordinates)."],
        ['Preview and CSV export', "Preview, search or sort records. Export CSV downloads matching rows."],
        ['Replace or remove', "Click the filename to replace it. Remove clears the dataset."],
      ] },
      { title: 'Fields', heading: '02 · Map your columns', intro: 'Match the required fields to your file.', topics: [
        ['Site Name Column', "Select the unique site ID column (e.g. TEST_0001)."],
        ['Sector Name Column', "Select the unique cell ID column (e.g. TEST_0001_A1)."],
        ['Longitude & Latitude Columns', "Map longitude (east/west) and latitude (north/south) correctly."],
        ['Azimuth Column', "Select antenna bearing in degrees: 0° north, 90° east, 180° south, 270° west."],
        ['Site Popup Info / Sector Popup Info', "Choose the attributes shown in the details panel and Google Earth balloon."],
      ] },
      { title: 'Style', heading: '03 · Customize geometry and appearance', intro: 'Set defaults or customize by category.', topics: [
        ['Antenna Beamwidth', "Set sector angle in degrees (default 35°), or assign an angle by category."],
        ['Coverage Radius', "Set wedge length in meters (default 120 m), or assign lengths by category. Not actual RF coverage."],
        ['Sector Color', "Choose one color, colors by category, or numeric range rules."],
        ['Site Tower Marker', "Default: No Icon. Choose an icon, color, size and opacity; optionally assign by category."],
        ['Map Display & Visibility', "Adjust marker scale and sector opacity. Beams, markers and site labels start enabled; cell labels off."],
        ['Category workflow', "Select a column and edit its categories. Recalculate & Redraw to apply."],
      ] },
      { title: 'Export', heading: '04 · Draw and export results', intro: 'Draw sectors and export results.', topics: [
        ['Calculate & Draw', "Draw sectors from coordinates, azimuth and style settings. Redraw after changes."],
        ['Original GIS', "Restore Original GIS shows the imported geometry and styles."],
        ['Export KMZ (Earth 3D)', "Download KMZ with the input filename; open it in Google Earth."],
        ['Clear Session', "Remove the current dataset and reset the map after confirmation."],
      ] },
      { title: 'Map Tools', heading: '05 · Navigate, search and measure', intro: 'Navigate, filter and measure on the map.', topics: [
        ['Search & column filters', "Search any attribute; filter by column and value. Select a result to zoom."],
        ['Map style and navigation', "Switch between SAT (Satellite) and OSM (OpenStreetMap). Use the navigation toolbar to zoom, center the map or reset north."],
        ['Box Zoom', "Drag a rectangle to zoom. Esc cancels."],
        ['Ruler / Point to Point', "Click two points to measure distance and azimuth. Save or clear the result."],
        ['Polygon', "Select three or more points to measure perimeter and area."],
        ['Saved GIS Files', "View, hide, zoom to or download saved measurements as KML."],
      ] },
    ],
  },
  my: {
    title: 'အသုံးပြုနည်း လမ်းညွှန်', subtitle: 'အသုံးပြုနည်းအတိုချုပ်အတွက် အမျိုးအစားရွေးပါ။', close: 'ပိတ်ရန်', navigation: 'လမ်းညွှန် အမျိုးအစားများ',
    sections: [
      { title: 'File Input', heading: '၀၁ · ဖိုင်ထည့်သွင်းခြင်းနှင့် ဒေတာစစ်ဆေးခြင်း', intro: 'ဖိုင်ထည့်သွင်းပြီး ဒေတာစစ်ဆေးပါ။', topics: [
        ['All Sites file', "CSV၊ TSV၊ Excel၊ TXT၊ KML၊ KMZ၊ SHP သို့မဟုတ် TAB ဖိုင်ကို ဆွဲထည့်ပါ။ GIS တွဲဖက်ဖိုင်များကို အတူရွေးပါ သို့မဟုတ် ZIP သုံးပါ။"],
        ['Spreadsheet ပြင်ဆင်ခြင်း', "Cell တစ်ခုလျှင် တစ်ကြောင်း။ Site၊ Cell၊ Latitude၊ Longitude နှင့် Azimuth ကော်လံများ ထည့်ပါ။"],
        ['Preview နှင့် CSV ထုတ်ယူခြင်း', "Preview တွင် ဒေတာရှာ၊ စီပြီး Export CSV ဖြင့် ထုတ်ယူပါ။"],
        ['Replace / Remove', "အမည်ကို နှိပ်၍ အစားထိုးပါ။ Remove ဖြင့် ဒေတာဖယ်ရှားပါ။"],
      ] },
      { title: 'Fields', heading: '၀၂ · ကော်လံများ သတ်မှတ်ခြင်း', intro: 'လိုအပ်သော ကော်လံများကို ရွေးပါ။', topics: [
        ['Site Name Column', "Site အမည်ကော်လံကို ရွေးပါ။ ဥပမာ TEST_0001။"],
        ['Sector Name Column', "Cell အမည်ကော်လံကို ရွေးပါ။ ဥပမာ TEST_0001_A1။"],
        ['Longitude နှင့် Latitude Column', "Longitude (အရှေ့/အနောက်) နှင့် Latitude (မြောက်/တောင်) ကို မှန်ကန်စွာ ရွေးပါ။"],
        ['Azimuth Column', "အင်တင်နာဦးတည်ချက် ဒီဂရီကို ရွေးပါ။ 0° မြောက်၊ 90° အရှေ့၊ 180° တောင်၊ 270° အနောက်။"],
        ['Site Popup Info / Sector Popup Info', "Details Panel နှင့် Google Earth တွင် ပြမည့် ကော်လံများ ရွေးပါ။"],
      ] },
      { title: 'Style', heading: '၀၃ · Sector ပုံစံနှင့် အရောင် ပြင်ဆင်ခြင်း', intro: 'Default သို့မဟုတ် Category အလိုက် ပြင်ဆင်ပါ။', topics: [
        ['Antenna Beamwidth', "Sector အကျယ်ထောင့် (မူလ 35°) ကို သတ်မှတ်ပါ သို့မဟုတ် Category အလိုက် ပြောင်းပါ။"],
        ['Coverage Radius', "Sector အလျား (မူလ 120 m) ကို သတ်မှတ်ပါ။ Category အလိုက် ပြောင်းနိုင်သည်။ အမှန်တကယ် RF Coverage မဟုတ်ပါ။"],
        ['Sector Color', "အရောင်တစ်ရောင်၊ Category အလိုက် သို့မဟုတ် Numeric Range အလိုက် ရွေးပါ။"],
        ['Site Tower Marker', "မူလ No Icon ဖြစ်သည်။ Icon၊ အရောင်၊ Scale နှင့် Opacity ရွေးပါ။ Category အလိုက်လည်း ပြောင်းနိုင်သည်။"],
        ['Map Display & Visibility', "Marker Scale နှင့် Sector Opacity ပြင်ပါ။ မူလ Beams၊ Markers နှင့် Site Labels ဖွင့်ထားပြီး Cell Labels ပိတ်ထားသည်။"],
        ['Category အသုံးပြုနည်း', "ကော်လံရွေး၍ Category များ ပြင်ပါ။ Recalculate & Redraw နှိပ်ပါ။"],
      ] },
      { title: 'Export', heading: '၀၄ · မြေပုံဆွဲခြင်းနှင့် ရလဒ်ထုတ်ယူခြင်း', intro: 'Sector ဆွဲ၍ ရလဒ်ထုတ်ယူပါ။', topics: [
        ['Calculate & Draw', "ကိုဩဒိနိတ်၊ Azimuth နှင့် Style ဖြင့် Sector ဆွဲပါ။ ပြင်ဆင်ပြီးလျှင် ပြန်ဆွဲပါ။"],
        ['Original GIS', "Restore Original GIS ဖြင့် မူလ Geometry နှင့် Style ပြန်ပြပါ။"],
        ['Export KMZ (Earth 3D)', "မူလဖိုင်အမည်ဖြင့် KMZ ထုတ်ယူပြီး Google Earth တွင် ဖွင့်ပါ။"],
        ['Clear Session', "အတည်ပြုပြီးပါက ဒေတာဖယ်ရှား၍ မြေပုံကို ပြန်သတ်မှတ်ပါ။"],
      ] },
      { title: 'Map Tools', heading: '၀၅ · မြေပုံ ရှာဖွေခြင်းနှင့် တိုင်းတာခြင်း', intro: 'မြေပုံပေါ်တွင် ရှာဖွေ၊ စစ်ထုတ်၊ တိုင်းတာပါ။', topics: [
        ['Search နှင့် Column Filter', "အချက်အလက်ရှာပါ၊ ကော်လံနှင့် တန်ဖိုးဖြင့် စစ်ထုတ်ပါ။ ရလဒ်နှိပ်၍ Zoom ချဲ့ပါ။"],
        ['Map Style နှင့် Navigation', "SAT (Satellite) နှင့် OSM (OpenStreetMap) ကို ပြောင်းလဲရွေးချယ်ပါ။ Navigation ခလုတ်များဖြင့် Zoom ချဲ့/ချုံ့၊ မြေပုံဗဟိုပြု၍ မြောက်အရပ်သို့ ပြန်ချိန်ပါ။"],
        ['Box Zoom', "စတုဂံဆွဲ၍ Zoom ချဲ့ပါ။ Esc ဖြင့် ပယ်ဖျက်ပါ။"],
        ['Ruler / Point to Point', "အမှတ်နှစ်ခုနှိပ်၍ အကွာအဝေးနှင့် Azimuth တိုင်းပါ။ Save သို့မဟုတ် Clear လုပ်ပါ။"],
        ['Polygon', "အနည်းဆုံး အမှတ်သုံးခုဖြင့် ပတ်လည်အလျားနှင့် ဧရိယာ တိုင်းပါ။"],
        ['Saved GIS Files', "သိမ်းထားသော တိုင်းတာမှုများကို ပြ/ဖျောက်၊ Zoom ချဲ့ သို့မဟုတ် KML ထုတ်ယူပါ။"],
      ] },
    ],
  },
};
