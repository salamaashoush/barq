//! The design rules a project turns on in `checks`, at the markup: a `style`
//! attribute that holds only fixed values (BARQ036) and a control drawn from
//! the bare HTML element (BARQ039).
//!
//! Both are about an application's own screens. A package that builds a
//! design system writes exactly these, so the codes are off until a project
//! names them (`Code::is_opt_in`), and this scan does not run while they are.

use oxc::ast::ast::{
    Expression, JSXAttribute, JSXAttributeItem, JSXAttributeName, JSXAttributeValue,
    JSXElementName, JSXOpeningElement, ObjectPropertyKind, Program, PropertyKey,
};
use oxc::ast_visit::{Visit, walk};
use oxc::span::Span;

use crate::analysis::without_type_wrappers;
use crate::diag::Code;

pub struct Finding {
    pub code: Code,
    pub span: Span,
    pub message: String,
}

pub fn scan(program: &Program<'_>, styles: bool, controls: bool) -> Vec<Finding> {
    let mut scan = Scan { styles, controls, found: Vec::new() };
    scan.visit_program(program);
    scan.found
}

struct Scan {
    styles: bool,
    controls: bool,
    found: Vec<Finding>,
}

impl<'a> Visit<'a> for Scan {
    fn visit_jsx_opening_element(&mut self, it: &JSXOpeningElement<'a>) {
        if let JSXElementName::Identifier(tag) = &it.name {
            let tag_name = tag.name.as_str();
            if self.styles {
                self.fixed_style(it);
            }
            if self.controls {
                self.control(it, tag_name, tag.span);
            }
        }
        walk::walk_jsx_opening_element(self, it);
    }
}

impl Scan {
    fn fixed_style(&mut self, it: &JSXOpeningElement<'_>) {
        let Some(style) = attribute(it, "style") else { return };
        let Some(value) = &style.value else { return };
        if !fixed(value) {
            return;
        }
        self.found.push(Finding {
            code: Code::Barq036,
            span: style.span,
            message: "This `style` holds only fixed values, so it is a class written as an \
                      attribute: it sits outside the stylesheet's layers, a theme or a density \
                      cannot reach it, and each copy repeats it. Move the declarations into a \
                      style (`const panel = app({ … })` through `layer`, or a `css` block) and \
                      pass its class. A value that changes while the page runs can stay in \
                      `style`."
                .to_string(),
        });
    }

    fn control(&mut self, it: &JSXOpeningElement<'_>, tag: &str, span: Span) {
        let component = match tag {
            "button" => "`Button`, or `IconButton` for one that is only an icon,",
            "select" => "`NativeSelect`, or `Select` for one with a searchable list,",
            "textarea" => "`Textarea`",
            "input" => match input_type(it).as_deref() {
                Some("hidden") => return,
                Some("checkbox") => "`Checkbox`, or `Switch` for a setting that applies at once,",
                Some("radio") => "`RadioGroup`",
                Some("range") => "`Slider`",
                _ => "`Input`",
            },
            _ => return,
        };
        self.found.push(Finding {
            code: Code::Barq039,
            span,
            message: format!(
                "`<{tag}>` is drawn by hand here, so it misses what the design system's control \
                 carries: the focus ring, the hover, pressed and disabled states, a height on \
                 the control grid and a touch target. Use {component} from `@barqjs/arc` or \
                 `@barqjs/ui`."
            ),
        });
    }
}

fn attribute<'b, 'a>(it: &'b JSXOpeningElement<'a>, name: &str) -> Option<&'b JSXAttribute<'a>> {
    it.attributes.iter().find_map(|item| match item {
        JSXAttributeItem::Attribute(attribute)
            if matches!(&attribute.name, JSXAttributeName::Identifier(id) if id.name == name) =>
        {
            Some(attribute.as_ref())
        }
        _ => None,
    })
}

/// The `type` of an `<input>`, when it is written as text.
fn input_type(it: &JSXOpeningElement<'_>) -> Option<String> {
    match attribute(it, "type")?.value.as_ref()? {
        JSXAttributeValue::StringLiteral(text) => Some(text.value.as_str()?.to_ascii_lowercase()),
        JSXAttributeValue::ExpressionContainer(container) => {
            match without_type_wrappers(container.expression.as_expression()?) {
                Expression::StringLiteral(text) => Some(text.value.as_str()?.to_ascii_lowercase()),
                _ => None,
            }
        }
        _ => None,
    }
}

/// Whether the value is known in the source and never changes: text, or an
/// object of named properties each holding a literal.
fn fixed(value: &JSXAttributeValue<'_>) -> bool {
    match value {
        JSXAttributeValue::StringLiteral(_) => true,
        JSXAttributeValue::ExpressionContainer(container) => {
            let Some(expression) = container.expression.as_expression() else { return false };
            match without_type_wrappers(expression) {
                Expression::ObjectExpression(object) => {
                    !object.properties.is_empty()
                        && object.properties.iter().all(|property| match property {
                            ObjectPropertyKind::ObjectProperty(property) => {
                                !property.computed
                                    && matches!(
                                        property.key,
                                        PropertyKey::StaticIdentifier(_)
                                            | PropertyKey::StringLiteral(_)
                                    )
                                    && literal(&property.value)
                            }
                            ObjectPropertyKind::SpreadProperty(_) => false,
                        })
                }
                other => literal(other),
            }
        }
        _ => false,
    }
}

fn literal(expression: &Expression<'_>) -> bool {
    match without_type_wrappers(expression) {
        Expression::StringLiteral(_) | Expression::NumericLiteral(_) => true,
        Expression::TemplateLiteral(template) => template.expressions.is_empty(),
        Expression::UnaryExpression(unary) => {
            matches!(without_type_wrappers(&unary.argument), Expression::NumericLiteral(_))
        }
        _ => false,
    }
}

/// Whether a style's `property: value` sets a font size as an absolute length
/// (BARQ037). `number` is a value written as a number, which the runtime gives
/// `px`. A size read through a token, a keyword and a relative size (`1em`,
/// `90%`, which follow the text around them) pass.
pub fn literal_size(property: &str, value: &str, number: bool) -> bool {
    if property != "font-size" && property != "font" {
        return false;
    }
    if number {
        return property == "font-size" && value != "0";
    }
    if value.contains("var(") {
        return false;
    }
    words(value).any(|word| {
        let digits = word.trim_start_matches(|c: char| c.is_ascii_digit() || c == '.' || c == '-');
        digits.len() < word.len()
            && word.starts_with(|c: char| c.is_ascii_digit() || c == '.')
            && ABSOLUTE_UNITS.contains(&digits)
    })
}

/// Whether a style's `property: value` names a colour outright (BARQ038):
/// a hex colour, a colour function or a named colour, anywhere outside a
/// `var()`. Custom properties are where tokens are defined, so they pass.
pub fn literal_colour(property: &str, value: &str) -> bool {
    if property.starts_with("--") || !(property.ends_with("color") || COLOURED.contains(&property))
    {
        return false;
    }
    let text = outside(&outside(&value.to_ascii_lowercase(), "var("), "url(");
    let bytes = text.as_bytes();
    for (at, _) in text.match_indices('#') {
        let hex = bytes[at + 1..].iter().take_while(|byte| byte.is_ascii_hexdigit()).count();
        if matches!(hex, 3 | 4 | 6 | 8) {
            return true;
        }
    }
    for function in COLOUR_FUNCTIONS {
        if text.match_indices(function).any(|(at, _)| {
            at == 0 || !(bytes[at - 1].is_ascii_alphanumeric() || bytes[at - 1] == b'-')
        }) {
            return true;
        }
    }
    words(&text).any(|word| NAMED_COLOURS.binary_search(&word).is_ok())
}

const ABSOLUTE_UNITS: [&str; 8] = ["px", "rem", "pt", "pc", "cm", "mm", "in", "q"];

const COLOURED: [&str; 19] = [
    "background",
    "border",
    "border-block",
    "border-block-end",
    "border-block-start",
    "border-bottom",
    "border-inline",
    "border-inline-end",
    "border-inline-start",
    "border-left",
    "border-right",
    "border-top",
    "box-shadow",
    "column-rule",
    "fill",
    "outline",
    "stroke",
    "text-decoration",
    "text-shadow",
];

const COLOUR_FUNCTIONS: [&str; 10] =
    ["rgb(", "rgba(", "hsl(", "hsla(", "hwb(", "lab(", "lch(", "oklab(", "oklch(", "color("];

/// The words of a value: runs of letters, digits, `.`, `-` and `%`.
fn words(value: &str) -> impl Iterator<Item = &str> {
    value
        .split(|c: char| !(c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '%')))
        .filter(|word| !word.is_empty())
}

/// `text` with every `open…)` group taken out, nested parentheses included.
fn outside(text: &str, open: &str) -> String {
    let mut out = String::with_capacity(text.len());
    let mut rest = text;
    while let Some(start) = rest.find(open) {
        out.push_str(&rest[..start]);
        let mut depth = 0usize;
        let mut end = rest.len();
        for (at, c) in rest[start..].char_indices() {
            match c {
                '(' => depth += 1,
                ')' => {
                    depth -= 1;
                    if depth == 0 {
                        end = start + at + 1;
                        break;
                    }
                }
                _ => {}
            }
        }
        rest = &rest[end..];
    }
    out.push_str(rest);
    out
}

/// CSS Color 4's named colours, sorted for the search.
const NAMED_COLOURS: [&str; 148] = [
    "aliceblue",
    "antiquewhite",
    "aqua",
    "aquamarine",
    "azure",
    "beige",
    "bisque",
    "black",
    "blanchedalmond",
    "blue",
    "blueviolet",
    "brown",
    "burlywood",
    "cadetblue",
    "chartreuse",
    "chocolate",
    "coral",
    "cornflowerblue",
    "cornsilk",
    "crimson",
    "cyan",
    "darkblue",
    "darkcyan",
    "darkgoldenrod",
    "darkgray",
    "darkgreen",
    "darkgrey",
    "darkkhaki",
    "darkmagenta",
    "darkolivegreen",
    "darkorange",
    "darkorchid",
    "darkred",
    "darksalmon",
    "darkseagreen",
    "darkslateblue",
    "darkslategray",
    "darkslategrey",
    "darkturquoise",
    "darkviolet",
    "deeppink",
    "deepskyblue",
    "dimgray",
    "dimgrey",
    "dodgerblue",
    "firebrick",
    "floralwhite",
    "forestgreen",
    "fuchsia",
    "gainsboro",
    "ghostwhite",
    "gold",
    "goldenrod",
    "gray",
    "green",
    "greenyellow",
    "grey",
    "honeydew",
    "hotpink",
    "indianred",
    "indigo",
    "ivory",
    "khaki",
    "lavender",
    "lavenderblush",
    "lawngreen",
    "lemonchiffon",
    "lightblue",
    "lightcoral",
    "lightcyan",
    "lightgoldenrodyellow",
    "lightgray",
    "lightgreen",
    "lightgrey",
    "lightpink",
    "lightsalmon",
    "lightseagreen",
    "lightskyblue",
    "lightslategray",
    "lightslategrey",
    "lightsteelblue",
    "lightyellow",
    "lime",
    "limegreen",
    "linen",
    "magenta",
    "maroon",
    "mediumaquamarine",
    "mediumblue",
    "mediumorchid",
    "mediumpurple",
    "mediumseagreen",
    "mediumslateblue",
    "mediumspringgreen",
    "mediumturquoise",
    "mediumvioletred",
    "midnightblue",
    "mintcream",
    "mistyrose",
    "moccasin",
    "navajowhite",
    "navy",
    "oldlace",
    "olive",
    "olivedrab",
    "orange",
    "orangered",
    "orchid",
    "palegoldenrod",
    "palegreen",
    "paleturquoise",
    "palevioletred",
    "papayawhip",
    "peachpuff",
    "peru",
    "pink",
    "plum",
    "powderblue",
    "purple",
    "rebeccapurple",
    "red",
    "rosybrown",
    "royalblue",
    "saddlebrown",
    "salmon",
    "sandybrown",
    "seagreen",
    "seashell",
    "sienna",
    "silver",
    "skyblue",
    "slateblue",
    "slategray",
    "slategrey",
    "snow",
    "springgreen",
    "steelblue",
    "tan",
    "teal",
    "thistle",
    "tomato",
    "turquoise",
    "violet",
    "wheat",
    "white",
    "whitesmoke",
    "yellow",
    "yellowgreen",
];

#[cfg(test)]
mod tests {
    use super::*;
    use crate::compile::compile;
    use crate::options::TransformOptions;

    fn found(source: &str, named: &[&str]) -> Vec<(Code, String)> {
        let options = TransformOptions {
            filename: Some("app.tsx".to_string()),
            checks: Some(
                named.iter().map(|code| vec![(*code).to_string(), "warning".to_string()]).collect(),
            ),
            ..TransformOptions::default()
        };
        let out = compile(source, &options.resolve()).expect("compiles");
        out.warnings
            .into_iter()
            .filter_map(|warning| {
                let code = warning.code?;
                code.is_opt_in()
                    .then(|| (code, source[warning.pos as usize..warning.end as usize].to_string()))
            })
            .collect()
    }

    const ALL: [&str; 4] = ["BARQ036", "BARQ037", "BARQ038", "BARQ039"];

    #[test]
    fn a_fixed_style_attribute_is_reported_and_a_changing_one_is_not() {
        let source = "export const V = (props) => (\n\
                      <div>\n\
                      <p style={{ padding: \"8px\", opacity: 0.5 }}>a</p>\n\
                      <p style=\"color: red\">b</p>\n\
                      <p style={{ width: props.width }}>c</p>\n\
                      <p style={{ ...props.style }}>d</p>\n\
                      <Card style={{ padding: \"8px\" }} />\n\
                      </div>\n\
                      );\n";
        let hits = found(source, &ALL);
        assert_eq!(
            hits,
            vec![
                (Code::Barq036, "style={{ padding: \"8px\", opacity: 0.5 }}".to_string()),
                (Code::Barq036, "style=\"color: red\"".to_string()),
            ]
        );
    }

    #[test]
    fn a_hand_made_control_is_reported_but_a_hidden_input_is_not() {
        let source = "export const V = () => (\n\
                      <form>\n\
                      <button type=\"button\">Go</button>\n\
                      <input type=\"checkbox\" />\n\
                      <input type=\"hidden\" name=\"id\" />\n\
                      <select />\n\
                      <textarea />\n\
                      <Button>Go</Button>\n\
                      </form>\n\
                      );\n";
        let hits = found(source, &ALL);
        let tags: Vec<&str> = hits.iter().map(|(_, text)| text.as_str()).collect();
        assert_eq!(tags, ["button", "input", "select", "textarea"]);
        assert!(hits.iter().all(|(code, _)| *code == Code::Barq039));
    }

    #[test]
    fn a_literal_size_and_colour_in_a_style_call_are_reported() {
        let source = "import { layer } from \"@barqjs/css\";\n\
                      const app = layer(\"app\");\n\
                      const SIZE = \"13px\";\n\
                      export const a = app({ fontSize: SIZE, color: \"#333\", borderColor: \"var(--border)\" });\n\
                      export const b = app({ fontSize: \"var(--text-xs)\", background: { default: \"white\", \":hover\": \"var(--accent)\" } });\n\
                      export const c = app.create({ title: { fontSize: 18, \"--ring\": \"#fff\" } });\n";
        let hits = found(source, &ALL);
        assert_eq!(
            hits,
            vec![
                (Code::Barq037, "SIZE".to_string()),
                (Code::Barq038, "\"#333\"".to_string()),
                (Code::Barq038, "\"white\"".to_string()),
                (Code::Barq037, "18".to_string()),
            ]
        );
    }

    #[test]
    fn nothing_is_reported_until_a_project_names_the_codes() {
        let source = "import { layer } from \"@barqjs/css\";\n\
                      const app = layer(\"app\");\n\
                      export const a = app({ fontSize: \"13px\", color: \"red\" });\n\
                      export const V = () => <button style={{ padding: \"8px\" }}>Go</button>;\n";
        assert_eq!(found(source, &[]), vec![]);
        let only = found(source, &["BARQ039"]);
        assert_eq!(only, vec![(Code::Barq039, "button".to_string())]);
    }

    #[test]
    fn the_named_colours_are_sorted_for_the_search() {
        assert!(NAMED_COLOURS.windows(2).all(|pair| pair[0] < pair[1]));
    }

    #[test]
    fn a_font_size_is_literal_when_it_is_an_absolute_length() {
        assert!(literal_size("font-size", "13px", false));
        assert!(literal_size("font-size", "0.8rem", false));
        assert!(literal_size("font-size", "13", true));
        assert!(literal_size("font", "600 12px/1.5 ui-monospace, monospace", false));
        assert!(!literal_size("font-size", "var(--text-xs)", false));
        assert!(!literal_size("font-size", "calc(var(--text-sm) * 0.9)", false));
        assert!(!literal_size("font-size", "inherit", false));
        assert!(!literal_size("font-size", "90%", false));
        assert!(!literal_size("font-size", "1em", false));
        assert!(!literal_size("font-size", "smaller", false));
        assert!(!literal_size("font", "inherit", false));
        assert!(!literal_size("line-height", "13px", false));
    }

    #[test]
    fn a_colour_is_literal_when_it_is_named_outside_a_token() {
        assert!(literal_colour("color", "#fff"));
        assert!(literal_colour("background-color", "oklch(0.5 0.2 258)"));
        assert!(literal_colour("border", "1px solid red"));
        assert!(literal_colour("box-shadow", "0 0 0 1px rgb(0 0 0 / 0.1)"));
        assert!(literal_colour("background", "color-mix(in oklab, var(--primary) 80%, black)"));
        assert!(!literal_colour("color", "var(--muted-foreground)"));
        assert!(!literal_colour("color", "var(--ui-surface, #fff)"));
        assert!(!literal_colour(
            "background",
            "color-mix(in oklab, var(--primary) 80%, transparent)"
        ));
        assert!(!literal_colour("border-color", "currentColor"));
        assert!(!literal_colour("background", "url(/tan.png)"));
        assert!(!literal_colour("--ui-ring-color", "#fff"));
        assert!(!literal_colour("border-radius", "4px"));
        assert!(!literal_colour("border", "1px solid var(--border)"));
        assert!(!literal_colour("color", "inherit"));
    }
}
