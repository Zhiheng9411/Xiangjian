import {test} from 'node:test';
import assert from 'node:assert/strict';
import '../front/model.js';
const m=globalThis.XJ_MODEL;
const list=[
 {id:'a',title:'石磨豆花',area:'都江堰',activity:'磨豆',count:12,score:4.9},
 {id:'b',title:'菜园',area:'邛崃',activity:'采摘',count:1,score:5}
];
test('unknown routes and displays fall back safely',()=>{
 assert.equal(m.readRoute('?page=unknown&view=other').page,'home');
 assert.equal(m.readRoute('?page=find&view=other').view,'cards');
});
test('detail URL preserves encoded filters and saved origin',()=>{
 const state={id:'a',q:'豆花 & 茶',area:'都江堰',view:'map',from:'saved'};
 assert.deepEqual(m.readRoute(m.routeUrl('detail',state)),{...state,page:'detail'});
});
test('query + district constrain the same data in both result views',()=>{
 const state={page:'find',q:' 豆花 ',area:'都江堰'};
 assert.deepEqual(m.select(list,{...state,view:'cards'},new Set()),[list[0]]);
 assert.deepEqual(m.select(list,{...state,view:'map'},new Set()),[list[0]]);
 assert.deepEqual(m.select(list,{...state,area:'邛崃'},new Set()),[]);
});
test('saved filters must not leak other fixtures',()=>{
 assert.deepEqual(m.select(list,{page:'saved'},new Set(['b'])),[list[1]]);
 assert.deepEqual(m.select(list,{page:'saved',q:'豆花'},new Set(['b'])),[]);
});
test('rating hides averages without enough reviews',()=>{
 assert.deepEqual(m.rating(list[1]),{score:null,count:1,label:'1 条评价'});
 assert.deepEqual(m.rating(list[0]),{score:'4.9',count:12,label:'12 条评价'});
 assert.deepEqual(m.rating({score:5}),{score:null,count:0,label:'暂无评价'});
});
test('URL search text is bounded and query specials stay literal',()=>{
 assert.equal(m.readRoute('?page=find&q='+'水'.repeat(90)).q.length,80);
 assert.equal(m.readRoute(m.routeUrl('find',{q:'<x>&'})).q,'<x>&');
});
