import { render } from "solid-js/web";
import modelos from "virtual:modelos";
import { iniciarMotor } from "./motor";
import App from "./App";
import "./estilo.css";

await iniciarMotor(modelos);
render(() => <App />, document.getElementById("raiz")!);
