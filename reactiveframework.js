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
DataReactive.prototype.update_property = function(dt, dd, construction, keys_transitive=[], token_update){
	construction.keypath ??= "";
	if(dd?.datatype=="type_torender"){//对于delta->value，遍历复制到value里
		dd.datavalue.forEach(ddi=>dt=this.update_property(dt, ddi, construction, keys_transitive, token_update));
		return dt;
	}
	if(dd===null) dd = structuredClone(construction.data_default);
	switch(construction.mergemode??"mode_incremental"){
		case "mode_transitive":
			if(!keys_transitive.includes(construction.keypath)){
				keys_transitive.push(construction.keypath);
				dt = Object.defineProperty(new DataReactive({datatype: "type_torender"}), "datavalue", {value: []});
			}
			dt.datavalue.push(dd);
			return dt;
		case "mode_incremental":
			if(dd instanceof Promise){
				return dd.then(pv_dd=>this.update_property(dt, pv_dd, construction, keys_transitive, token_update))
					.catch(error => dt);//如果是网络异常，则跳过此次更新
			}
			if(dt instanceof Promise){
				return dt.then(pv_dt=>this.update_property(pv_dt, dd, construction, keys_transitive, token_update))
			}
			if((construction.isprimary??true) || typeof(dd)!="object") return dd; //dd[k]=undefined
			if(dd instanceof Array){
				if(dt===undefined) return dd;
				dt.push(...dd);
				return dt;
			}
			break;
		//case "mode_decremental":
		//	break;
	}
	if(dt===undefined) dt = {}; //为处理所有嵌套dd[k]==null
	Object.keys(dd).forEach((k)=>{
		if(token_update && dd[k] instanceof Promise){
			const pd=Promise.withResolvers(), pt=Promise.withResolvers(); let pt_origin=dt[k];
			dd[k].then(pv_ddk=>{
				if(pt_origin instanceof Promise) pt_origin=pt_origin.catch(pv_dtk=>pv_dtk);
				const ddk = this.update_property(pt_origin, pv_ddk, Object.defineProperty(construction[k]??{}, "keypath", {value: construction.keypath+"."+k, configurable: true}), keys_transitive, token_update);

				if(token_update.is_canceled){pd.reject(pv_ddk); pt.reject(ddk);}
				else{pd.resolve(pv_ddk); pt.resolve(ddk);}
			});
			dd[k]=pd.promise; dt[k]=pt.promise;
			dd[k].then(pv_ddk=>dd[k]=pv_ddk); dt[k].then(pv_dtk=>dt[k]=pv_dtk).catch(pv_dtk=>dt[k]=pv_dtk);
			return;
		}
		dt[k] = this.update_property(dt[k], dd[k], Object.defineProperty(construction[k]??{}, "keypath", {value: construction.keypath+"."+k, configurable: true}), keys_transitive, token_update);
	});
	return dt;
}
DataReactive.prototype.merge = function(rd_torender, token_merge){
	const keys_transitive = [];
	Object.defineProperty(DataReactive.temp_dd, "datadelta", {enumerable: true});
	for(let rd of rd_torender){ switch(rd?.datatype){
		case "type_skipping":
			break;
		default: //type_torender、undefined
			DataReactive.temp_dd.datadelta = rd;
			this.update_property(this, DataReactive.temp_dd, {isprimary: false, datadelta: this.construction, keypath: ""}, keys_transitive);
			break;
	}}
	Object.defineProperty(DataReactive.temp_dd, "datadelta", {enumerable: false});
	DataReactive.temp_dd.datavalue = this.datadelta;
	Object.defineProperty(DataReactive.temp_dd, "datavalue", {enumerable: true});
	this.update_property(this, DataReactive.temp_dd, {isprimary: false, datavalue: this.construction, keypath: ""}, undefined, token_merge);
	Object.defineProperty(DataReactive.temp_dd, "datavalue", {enumerable: false});
};
DataReactive.flag_connectedcallback = new DataReactive({datatype: "type_skipping"});
DataReactive.temp_dd = new DataReactive();
DataReactive.TokenUpdate = function(is_canceled){
	this.is_canceled_locked = is_canceled;
	this.is_canceled = is_canceled ?? false;
};
Object.defineProperty(DataReactive.TokenUpdate.prototype, "is_canceled", {
	get(){return this._is_canceled},
	set(v){
		if(this.is_canceled_locked===undefined) this._is_canceled = v;
		else this._is_canceled = this.is_canceled_locked;
	}
})

Object.defineProperties(HTMLElement.prototype, {
	"rd_torender": {
		get(){return this._rd_torender ??= [];}
	},
	token_merge: {
		value: new DataReactive.TokenUpdate(true),
		writable: true,
	}
})

HTMLElement.prototype.RDCLASS = DataReactive;
function _render(render_prototype){
	return function(rd, render=render_prototype, token_merge=new DataReactive.TokenUpdate()){
		this.rd_torender.push(rd);
		if(this.rd_torender[0]==DataReactive.flag_connectedcallback) return this.rd_torender.length = 0;
		if(this.__proto__.constructor==HTMLElement && this.tagName.includes("-")) return; //排除还没有升级的自定义元素
		if(!this.isConnected) return;

		this.reactivedata ??= this.RDCLASS==DataReactive ? new this.RDCLASS() : this.RDCLASS.call(Reflect.construct(DataReactive, [], this.RDCLASS), this); //this.reactivedata = this.RDCLASS.call(DataReactive.call(Object.create(this.RDCLASS.prototype)));
		this.reactivedata.datadelta = undefined;
		this.token_merge.is_canceled = true;
		this.token_merge=token_merge;
		this.reactivedata.merge(this.rd_torender, this.token_merge);
		this.rd_torender.length = 0;
		Promise.resolve(render.call(this, this.reactivedata.datadelta, this.reactivedata.datavalue))
		.catch(error=>console.error(error));
	};
};

function _connected(connectedCallback){
	return function(){
		if(this.rd_torender.length) this.reactiverender(DataReactive.flag_connectedcallback);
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

HTMLElement.prototype.reactiverender = _render(function(delta, value, render_disposable){
	throw TypeError("typeof(render_disposable) is "+typeof(render_disposable));
});

HTMLElement.prototype.reactiverender_for = function(rdarray, render_acquired){
	//if(!rdarray) throw new Error("rdarray必须是数组, 否则此方法不应该有机会调用");
	this.Ns_active ??= [this];
	this.Ns_inactive ??= [];
	this.container ??= this.parentElement;
	if(rdarray.datatype=="type_skipping") return this.Ns_active.forEach(item=>item.reactiverender(rdarray));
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