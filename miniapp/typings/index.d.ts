// Minimal ambient declarations so the project can be type-checked without network-installed typings.
declare const wx: any;
declare function App(options: any): void;
declare function Page(options: any): void;
declare function getApp<T = any>(): T;
declare function Component(options: any): void;
declare function getCurrentPages(): any[];
declare function setTimeout(handler: () => void, timeout?: number): number;
declare function clearTimeout(id: number): void;
declare function setInterval(handler: () => void, timeout?: number): number;
declare function clearInterval(id: number): void;