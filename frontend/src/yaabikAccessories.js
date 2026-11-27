import catalog from '../../yaabik_accessories.json' with {type:'json'};
export const YAABIK_ACCESSORIES = catalog;
export const ACCESSORY_BY_ID = Object.fromEntries(catalog.map(item => [item.id, item]));
export const ACCESSORY_SLOTS = [
  {id:'antenna',name:'Антенна',number:'01'},
  {id:'patch',name:'Корпус',number:'02'},
  {id:'module',name:'Модуль',number:'03'},
];
