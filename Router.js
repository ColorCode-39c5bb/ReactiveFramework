export default function Router(config_route) {
	this.Ns_link_config = new Map();
	this.Ns_link_page = new Map();
	const setroute = (route)=>{
		route.forEach((route)=>{
			this.Ns_link_config.set(route.path, route);
			if(route.routes) setroute(route.routes);
		});
	}
	setroute(config_route);
	document.querySelectorAll("a[route]").forEach(a=>{
		a.href = a.getAttribute("route");
		a.addEventListener("click", (e)=>{
			e.preventDefault();
			this.push(a.getAttribute("href"));
		}, false);
	});
	document.querySelectorAll("[route]:not(a)").forEach((page)=>{
		page.page_container = page.parentElement;
		this.Ns_link_page.set(page.getAttribute("route"), page);
		page.remove();
	});
	const appmain = document.getElementById("appmain");
	this.Ns_link_page.set(".", appmain);
	appmain.page_container = appmain.parentElement;
	appmain.remove();

	window.addEventListener("popstate", this.render.bind(this), false);
	//window.addEventListener("load", this.render.bind(this), false);
}

Router.prototype.render = function() {
	if(window.location.href.length<document.baseURI.length) return window.location.replace(document.baseURI); //根路径必须有末尾的"/"
	const topath_without_qurey = window.location.pathname.slice(new URL(document.baseURI).pathname.length-1).split("/");
	for(let i=0, path="."+topath_without_qurey[i]; i<topath_without_qurey.length; i++, path+=("/"+topath_without_qurey[i])){
		const page = this.Ns_link_page.get(path);
		if(page===undefined) return this.render_error(404);
		if(page.isConnected) continue;
		page.page_container.replaceChildren(page);
	}
	window.dispatchEvent(new Event("routechange"));
}

Router.prototype.push = function(topath) {
	const topath_without_qurey = new URL(topath, document.baseURI).pathname.slice(new URL(document.baseURI).pathname.length-1);
	history.pushState(this.Ns_link_config.get("."+topath_without_qurey).state, '', topath);
	this.render();
}

Router.prototype.replace = function(topath) {
	const topath_without_qurey = new URL(topath, document.baseURI).pathname.slice(new URL(document.baseURI).pathname.length-1);
	history.replaceState(this.Ns_link_config.get("."+topath_without_qurey).state, '', topath);
	this.render();
}

Router.prototype.render_error = function(code){
	this.Ns_link_page.get(".").page_container.replaceChildren(Router.document_template.getElementById("ERROR_"+code).content.cloneNode(true));
}

import {getTemplate} from "@/reactiveframework.js"
Router.document_template = await getTemplate(import.meta.url, "error.html");