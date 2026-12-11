function DataReactive(o){//datatype, construction
	Object.assign(this, o);
	this.datadelta = undefined; this.datavalue = undefined;
	return this;
}
Object.defineProperties(DataReactive.prototype, {
	datatype: {set(v){Object.defineProperty(this, "datatype", {value: v, enumerable: false});}},
	construction: {set(v){Object.defineProperty(this, "construction", {value: v, enumerable: false});}},
	datadelta: {set(v){Object.defineProperty(this, "datadelta", {value: v, enumerable: false, configurable: true, writable: true});}},
	datavalue: {set(v){Object.defineProperty(this, "datavalue", {value: v, enumerable: false, configurable: true, writable: true});}},
});
DataReactive.prototype.update_property = function(dt, dd, construction, keys_transitive=[]){
	if(dt instanceof Promise) return dt.then(dt_pv=>this.update_property(dt_pv, dd, construction, keys_transitive));
	if(dt===undefined) dt = {}; //为处理所有嵌套dd[k]==null
	Object.keys(dd).forEach((k)=>{
		if(dd[k]?.datatype=="type_torender") return dd[k].datavalue.forEach(ddki=>dt=this.update_property(dt, Object.fromEntries([[k,ddki]]), construction, keys_transitive)); //对于delta->value，遍历复制到value里
		if(dd[k]===null) dd[k] = structuredClone(construction[k]?.data_default);
		switch(construction[k]?.mergemode??"mode_incremental"){
			case "mode_transitive":
				const keypath = construction.keypath+"."+k;
				if(!keys_transitive.includes(keypath)){
					keys_transitive.push(keypath);
					dt[k] = Object.defineProperty(new DataReactive({datatype: "type_torender"}), "datavalue", {value: []});
				}
				return dt[k].datavalue.push(dd[k]);
			case "mode_incremental":
				if((construction[k]?.isprimary??true) || typeof(dd[k])!="object") return dt[k]=dd[k]; //dd[k]=undefined
				if(dd[k].__proto__.constructor==Array){
					if(dt[k]===undefined) return dt[k]=dd[k];//dt[k]=[]; dt[k].push(...dd[k]);
					return dt[k].push(...dd[k]);
				}
				if(dt[k]==dd[k]) return;
				if(dd[k].__proto__.constructor==Promise){
					return dt[k]=dd[k].then(ddk_pv=>this.update_property(dt, Object.fromEntries([[k,ddk_pv]]), construction, keys_transitive)[k]);
				}
				break;
			//case "mode_decremental":
			//	break;
		}
		//Object
		dt[k] = this.update_property(dt[k], dd[k], Object.defineProperty(construction[k]??{}, "keypath", {value: construction.keypath+"."+k, configurable: true}), keys_transitive);
	});
	return dt;
}
DataReactive.prototype.merge = function(rd_torender){
	const keys_transitive = [];
	for(let rd of rd_torender){ switch(rd?.datatype){
		case "type_skipping":
			break;
		default: //type_torender、undefined
			this.update_property(this, Object.defineProperty(DataReactive.temp_dd, "datadelta", {value: rd, enumerable: true}), {datadelta: this.construction, keypath: ""}, keys_transitive);
			break;
	}}
	Object.defineProperty(DataReactive.temp_dd, "datadelta", {enumerable: false});
	DataReactive.temp_dd.datavalue = this.datadelta;
	Object.defineProperty(DataReactive.temp_dd, "datavalue", {enumerable: true});
	this.update_property(this, DataReactive.temp_dd, {datavalue: this.construction, keypath: ""});
	Object.defineProperty(DataReactive.temp_dd, "datavalue", {enumerable: false});
};
DataReactive.flag_connectedcallback = new DataReactive({datatype: "type_skipping"});
DataReactive.temp_dd = new DataReactive();

Object.defineProperty(HTMLElement.prototype, "rd_torender", {
	get(){return this._rd_torender ??= [];}
})
function _render(render){
	return function(rd, render_acquired){
		this.rd_torender.push(rd);
		if(this.rd_torender[0]==DataReactive.flag_connectedcallback) return this.rd_torender.length = 0;
		if(this.__proto__.constructor==HTMLElement && this.tagName.includes("-")) return; //排除还没有升级的自定义元素
		if(!this.isConnected) return;

		this.reactivedata ??= this.RDCLASS==DataReactive ? new this.RDCLASS() : this.RDCLASS.call(Reflect.construct(DataReactive, [], this.RDCLASS), this); //this.reactivedata = this.RDCLASS.call(DataReactive.call(Object.create(this.RDCLASS.prototype)));
		this.reactivedata.datadelta = undefined;
		this.reactivedata.merge(this.rd_torender);
		this.rd_torender.length = 0;
		render.call(this, this.reactivedata.datadelta, this.reactivedata.datavalue, render_acquired);
	};
};

function _connected(connectedCallback){
	return function(){
		if(this.rd_torender.length) this.reactiverender(this.RDCLASS.flag_connectedcallback);
		return connectedCallback.call(this);
	}
}

const defaultStyleSheet = new CSSStyleSheet();
for(let i=1; i<document.styleSheets[0].cssRules.length; i++) defaultStyleSheet.insertRule(document.styleSheets[0].cssRules[i].cssText);
HTMLElement.prototype.initShadowRoot = function(C){
	this.attachShadow({mode: "open"});
	this.shadowRoot.adoptedStyleSheets.push(defaultStyleSheet);
	this.shadowRoot.appendChild(C.template.content.cloneNode(true));
	this.shadowRoot.querySelectorAll(".fold-trigger").forEach(element=>element.addEventListener("click", e=>element.parentElement.classList.toggle("fold")));
	this.shadowRoot.querySelectorAll(".fold-trigger").forEach(element=>element.parentElement.classList.add("fold"));
}

HTMLElement.prototype.RDCLASS = DataReactive;
HTMLElement.prototype.reactiverender = _render(function(delta, value, render_acquired){
	//到这里只有内置元素
	if(typeof(render_acquired)!="function") return;
	render_acquired.call(this, delta, value);
});
HTMLElement.prototype.reactiverender_for = function(rdarray, render_acquired){
	//if(!rdarray) throw new Error("rdarray必须是数组, 否则此方法不应该有机会调用");
	this.Ns_active ??= [this];
	this.Ns_inactive ??= [];
	this.container ??= this.parentElement;
	rdarray.forEach((rdi, i)=>{ //数组、可迭代对象
		let next = this.Ns_active[i];
		if(!next){
			next = this.Ns_inactive.pop();
			//if(!next) next = document.createElement(this.tagName.toLowerCase());
			if(!next) next = this.cloneNode(true);
			this.container.appendChild(next);
			this.Ns_active.push(next);
		}
		next.reactiverender(rdi, render_acquired);
	});
	for(let j=this.Ns_active.length-rdarray.length; j>0; j--){
		const item = this.Ns_active.pop();
		item.remove();
		this.Ns_inactive.push(item);
	}
};

const requestCache = new Map();
export function getTemplate(moduleImportMetaUrl, templateRelativePath){
	const templateURL = new URL(templateRelativePath, moduleImportMetaUrl).href;
	if(requestCache.has(templateURL)) return requestCache.get(templateURL);
	const promise = fetch(templateURL).then(response => response.text()).then(text => new DOMParser().parseFromString(text, "text/html"))
	requestCache.set(templateURL, promise);
	return promise;
}
export function react(constructor_customelement){
	Promise.all(requestCache.values()).then(()=>{
		for(let C of constructor_customelement){
			C.prototype.reactiverender = _render(C.prototype.reactiverender);
			C.prototype.connectedCallback = _connected(C.prototype.connectedCallback);
			if(C.prototype.RDCLASS==DataReactive) continue;
			Object.setPrototypeOf(C.prototype.RDCLASS, DataReactive);
			Object.setPrototypeOf(C.prototype.RDCLASS.prototype, DataReactive.prototype);
		}
		for(let C of constructor_customelement) customElements.define(C.template.id, C);
	});
}