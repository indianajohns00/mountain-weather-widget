'use strict';

(function exposePackingData(root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.PACKING_CHECKLIST_DATA = factory();
  }
})(typeof window !== 'undefined' ? window : globalThis, () => {
  const items = {
    transceiver: {
      label: 'Transceiver',
      rescue: true,
      detail: 'Wear it close to your body, switched on. Avalanche Canada says the battery should be at least 40%, or the manufacturer’s recommended minimum for the day. Check that everyone is in transmit mode at the trailhead.'
    },
    probe: {
      label: 'Probe',
      rescue: true,
      detail: 'Keep a collapsible probe in your pack. Carry a 300 cm or longer probe as your standard; many rescues need more depth than shorter probes can reach.'
    },
    shovel: {
      label: 'Shovel',
      rescue: true,
      detail: 'Carry a metal avalanche shovel with an extendable shaft. Do not rely on a plastic shovel in avalanche debris. On a sled, carry a separate shovel for digging out the machine.'
    },
    boots: {
      label: 'Boots',
      detail: 'Sturdy, weather-appropriate boots. Ski-touring boots should fit your bindings; snowmobile boots should be warm and give ankle support.'
    },
    skins: {
      label: 'Skins',
      detail: 'Climbing skins trimmed to your skis or splitboard. Check the glue and tail clips before heading out.'
    },
    poles: {
      label: 'Poles',
      detail: 'Ski poles are useful for balance and climbing. Splitboarders benefit from collapsible poles too.'
    },
    'skis-snowboard': {
      label: 'Skis / snowboard',
      detail: 'Touring skis with touring bindings, or a splitboard. Bring climbing skins for the uphill.'
    },
    sunglasses: {
      label: 'Sunglasses',
      detail: 'Sunglasses for sun and glare. Snow reflects a lot of UV, even when the air feels cool.'
    },
    layers: {
      label: 'Layers',
      detail: 'A base layer, an insulating mid layer, and a windproof or waterproof shell, plus a warm outer layer for stops. Adjust to the forecast and how hard you will be working.'
    },
    water: {
      label: 'Water',
      detail: 'An insulated bottle or reliable water setup. Hydration hoses can freeze in cold weather.'
    },
    navigation: {
      label: 'Navigation',
      detail: 'Map and compass, plus an offline map or GPS if you use one. Do not rely only on phone signal or battery.'
    },
    headlamp: {
      label: 'Headlamp',
      detail: 'Headlamp with spare batteries. Winter days are short.'
    },
    'first-aid-kit': {
      label: 'First aid kit',
      detail: 'A first aid kit suited to your group, including personal medications and blister care.'
    },
    'emergency-shelter': {
      label: 'Emergency shelter',
      detail: 'An emergency bivy or space blanket. It is often shared gear, so agree who is carrying it.'
    },
    helmet: {
      label: 'Helmet',
      detail: 'A helmet appropriate to the activity. Avalanche trauma is a major risk; wear it.'
    },
    'pack-airbag': {
      label: 'Pack / airbag',
      detail: 'Check your pack and, if you use one, that your avalanche airbag is armed, charged or pressurized, and tested. An airbag is recommended safety gear; it does not replace a transceiver, probe, or shovel.'
    },
    'gloves-headwear': {
      label: 'Gloves & headwear',
      detail: 'Warm gloves and headwear for cold stops and descents.'
    },
    food: {
      label: 'Food',
      detail: 'Lunch and enough food for the day, plus a little extra for delays.'
    },
    communications: {
      label: 'Communications',
      detail: 'Phone, radio, satellite messenger, or personal locator beacon as appropriate for the area. Check coverage and how you would call for help.'
    },
    'spare-batteries': {
      label: 'Spare batteries',
      detail: 'Spare batteries for the headlamp, and for the transceiver if it uses replaceable cells.'
    },
    'repair-kit': {
      label: 'Repair kit',
      detail: 'Tools and spares for your personal gear. For skiing, that could include a strap, binding parts, pole repair, and a multi-tool. For sledding, the machine tool kit is a separate item.'
    },
    'sunscreen-lip': {
      label: 'Sunscreen & lip chap',
      detail: 'Sunscreen and SPF lip balm. Snow reflects UV even on cloudy days.'
    },
    'emergency-puffy': {
      label: 'Emergency puffy',
      detail: 'An extra insulated jacket for long stops or an emergency. Keep it dry.'
    },
    'fire-starting': {
      label: 'Fire starting supplies',
      detail: 'A lighter and waterproof matches or fire starter, kept in a dry pouch.'
    },
    'trip-plan': {
      label: 'Trip plan',
      detail: 'Leave your route, expected return time, and emergency contact with someone reliable.'
    },
    harness: {
      label: 'Harness',
      detail: 'A climbing harness that fits over your layers and has gear loops for the hardware you are carrying.'
    },
    rope: {
      label: 'Rope',
      detail: 'A rope for glacier or roped travel, appropriate to your team and route. Know the system you plan to use.'
    },
    'crevasse-rescue-kit-ski': {
      label: 'Crevasse rescue kit',
      detail: 'Your crevasse rescue kit: carabiners, pulleys, prusiks, and anchor materials for your system. Know how to use it.'
    },
    crampons: {
      label: 'Crampons',
      detail: 'Boot crampons fitted to your boots for firm snow or ice. Check the fit before heading out.'
    },
    'ice-axe': {
      label: 'Ice axe',
      detail: 'An ice axe appropriate to the route. Know how to use it.'
    },
    'ski-crampons': {
      label: 'Ski crampons',
      detail: 'Ski crampons for icy skin tracks or firm snow. Check that they fit your skis.'
    },
    'belay-rappel': {
      label: 'Belay / rappel',
      detail: 'A belay or rappel device and the carabiners and rope it requires. Know the system.'
    },
    'snow-ice-anchors': {
      label: 'Snow and ice anchors',
      detail: 'Pickets, deadmen, ice screws, or V-threads as your route requires, plus the tools to place them.'
    },
    'other-hardware': {
      label: 'Other hardware',
      detail: 'Slings, cords, a V-thread tool, and route-specific anchor hardware. Carabiners are covered in the crevasse rescue kit.'
    },
    thermos: {
      label: 'Thermos',
      detail: 'A hot drink in an insulated bottle.'
    },
    'spare-gloves': {
      label: 'Spare gloves',
      detail: 'A second pair of gloves for dry hands.'
    },
    'hand-warmers': {
      label: 'Hand warmers',
      detail: 'Hand warmers are useful for cold stops and emergencies.'
    },
    camera: {
      label: 'Camera',
      detail: 'An optional camera or action camera.'
    },
    buff: {
      label: 'Buff',
      detail: 'Light neck or face protection for wind and cold.'
    },
    snacks: {
      label: 'Snacks',
      detail: 'Extra easy-to-eat snacks beyond your main food.'
    },
    'power-bank': {
      label: 'Power bank',
      detail: 'A charged power bank and cable for your phone or other devices.'
    },
    'heated-socks': {
      label: 'Heated socks',
      detail: 'Battery-powered heated socks. Turn them off and keep them clear of your transceiver when searching.'
    },
    'glob-stopper': {
      label: 'Glob Stopper',
      detail: 'Skin wax for wet, warm snow when skins start to glop. Apply it in the field and keep it somewhere easy to reach.'
    },
    goggles: {
      label: 'Goggles',
      detail: 'Goggles for wind, snow, and glare.'
    },
    'snow-study-kit': {
      label: 'Snow study kit',
      detail: 'A snow study kit with a loupe, crystal screen, ruler, write-in-the-rain notebook, and saw.'
    },
    'parks-pass': {
      label: 'Parks pass',
      detail: 'A valid park pass or day-use permit for your route, such as a Parks Canada Discovery Pass.'
    },
    'crevasse-rescue-kit-sled': {
      label: 'Crevasse rescue kit',
      detail: 'Carry a crevasse rescue kit when your route crosses a glacier. All glacier kits will include a rope and harness alongside your pulleys and carabiners.'
    },
    tether: {
      label: 'Tether (attached)',
      detail: 'Snowmobile tether/kill switch. Attach it to your body before riding, not just to the machine.'
    },
    'tow-rope': {
      label: 'Tow rope',
      detail: 'A tow rope or strap for recovering a stuck or disabled snowmobile.'
    },
    'emergency-pulley': {
      label: 'Emergency pulley',
      detail: 'A pulley for emergency snowmobile recovery, useful for redirecting a tow line or building a simple haul system.'
    },
    'spare-belt': {
      label: 'Spare belt',
      detail: 'A spare drive belt that fits your snowmobile.'
    },
    'spark-plugs': {
      label: 'Spark plugs',
      detail: 'Spare spark plugs for your snowmobile.'
    },
    'sled-tool-kit': {
      label: 'Sled tool kit',
      detail: 'A tool kit and the common spares for your machine.'
    },
    saw: {
      label: 'Saw',
      detail: 'A compact hand saw for branches or snow work.'
    },
    'dig-out-shovel': {
      label: 'Dig-out shovel',
      detail: 'A separate shovel for digging out the snowmobile. Do not use your avalanche rescue shovel for this task.'
    },
    'extra-fuel': {
      label: 'Extra fuel',
      detail: 'Extra fuel only if your route and range require it. Carry it safely.'
    }
  };

  const activities = {
    ski: {
      label: 'Ski tourer',
      intro: 'A starting checklist for a day of ski touring. Adjust it for the season, the route, and your group.',
      note: 'This is a memory aid, not a guarantee. Add route-specific gear and get the training for the terrain you are travelling in.',
      essentials: [
        'transceiver',
        'probe',
        'shovel',
        'trip-plan',
        'boots',
        'skins',
        'poles',
        'skis-snowboard',
        'sunglasses',
        'layers',
        'water',
        'navigation',
        'headlamp',
        'first-aid-kit',
        'emergency-shelter',
        'helmet',
        'pack-airbag',
        'gloves-headwear',
        'food',
        'communications',
        'spare-batteries',
        'repair-kit',
        'sunscreen-lip',
        'emergency-puffy',
        'fire-starting'
      ],
      sections: [
        {
          id: 'mountaineering',
          label: 'Mountaineering',
          note: 'Only for routes that call for them. These are not optional when your route requires them.',
          items: [
            'harness',
            'rope',
            'crevasse-rescue-kit-ski',
            'crampons',
            'ice-axe',
            'ski-crampons',
            'belay-rappel',
            'snow-ice-anchors',
            'other-hardware'
          ]
        },
        {
          id: 'extras',
          label: 'Extras',
          note: 'Comfort and optional additions.',
          items: [
            'thermos',
            'spare-gloves',
            'hand-warmers',
            'camera',
            'buff',
            'snacks',
            'power-bank',
            'heated-socks',
            'glob-stopper',
            'goggles',
            'parks-pass',
            'snow-study-kit'
          ]
        }
      ]
    },
    sled: {
      label: 'Sledder',
      intro: 'A starting checklist for a day of mountain snowmobiling. Adjust it for the season, the route, and your group.',
      note: 'This is a memory aid, not a guarantee. Add route-specific gear, check your machine, and get the training for the terrain you are travelling in.',
      itemDetails: {
        helmet: 'A helmet appropriate for the activity. Sled helmets should be DOT approved.',
        'spare-gloves': 'A second pair of gloves. On a snowmobile, wet hands are common, so carry at least one dry pair.',
        goggles: 'Goggles for wind, snow, and glare. Required eye protection for sledders.'
      },
      essentials: [
        'transceiver',
        'probe',
        'shovel',
        'trip-plan',
        'tether',
        'helmet',
        'goggles',
        'pack-airbag',
        'boots',
        'layers',
        'water',
        'food',
        'navigation',
        'headlamp',
        'first-aid-kit',
        'emergency-shelter',
        'gloves-headwear',
        'spare-gloves',
        'communications',
        'spare-batteries',
        'repair-kit',
        'sunscreen-lip',
        'emergency-puffy',
        'fire-starting'
      ],
      sections: [
        {
          id: 'sled-recovery',
          label: 'Sled & recovery',
          note: 'Machine recovery and repair gear. Add what your sled and route need.',
          items: [
            'tow-rope',
            'emergency-pulley',
            'spare-belt',
            'spark-plugs',
            'sled-tool-kit',
            'saw',
            'dig-out-shovel'
          ]
        },
        {
          id: 'extras',
          label: 'Extras',
          note: 'Comfort and extra items. Crevasse rescue gear is route-dependent and is not optional if you cross a glacier.',
          items: [
            'crevasse-rescue-kit-sled',
            'thermos',
            'hand-warmers',
            'camera',
            'buff',
            'snacks',
            'power-bank',
            'heated-socks',
            'extra-fuel',
            'sunglasses',
            'snow-study-kit'
          ]
        }
      ]
    }
  };

  return { items, activities };
});
