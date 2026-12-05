//! A Block's presence probe: whether the part it builds draws anything, asked
//! without building it.
//!
//! A part written as a choice, `header={x() ? <b /> : undefined}`, crosses as
//! one Block whichever way the choice goes, so a component cannot compare the
//! prop with `undefined` to decide whether to draw the wrapper around it. It
//! could build the part and look, and while hydrating that build claims the
//! server's nodes before the wrapper that holds them. The probe is the same
//! expression with every construction replaced by `1`, a value that draws,
//! handed to the runtime beside the Block (`_$block(build, probe)`), so the question is
//! answered by evaluating the choice alone.
//!
//! A probe is made only where every leaf it keeps is a READ: a literal, a name,
//! a member, a prop read, a signal accessor's call. A leaf that calls anything
//! else might build, so such a Block gets no probe and the runtime counts it as
//! drawing, which is what comparing it with `undefined` always said.

use oxc::allocator::{CloneIn, Vec as ArenaVec};
use oxc::ast::ast::{
    ArrayExpressionElement, Expression, IdentifierReference, JSXElement, JSXFragment, NumberBase,
};
use oxc::ast_visit::Visit;
use oxc::span::{GetSpan, Span};

use crate::analysis::symbol_of;
use crate::codegen::Helper;
use crate::ir::SourceKind;
use crate::props_sugar::{READ, READ_ATTR};

use super::shape::Shaper;

impl<'a> Shaper<'a, '_> {
    /// The probe for a Block whose body is `value`, when the body is a choice
    /// and the probe can be made from reads alone.
    pub(super) fn presence(&self, value: &Expression<'a>, span: Span) -> Option<Expression<'a>> {
        let chooses = matches!(
            strip(value),
            Expression::ConditionalExpression(_)
                | Expression::LogicalExpression(_)
                | Expression::SequenceExpression(_)
                | Expression::ArrayExpression(_)
        );
        if !chooses {
            return None;
        }
        let probe = self.probe(value)?;
        if always_draws(&probe) {
            return None;
        }
        Some(self.thunk(probe, span, None))
    }

    /// The probe for children as written, before a conditional among them is
    /// lowered to a branch region whose choice the probe can no longer read.
    pub(super) fn children_presence(
        &self,
        kids: &[Expression<'a>],
        span: Span,
    ) -> Option<Expression<'a>> {
        if let [kid] = kids {
            return self.presence(kid, span);
        }
        let elements = ArenaVec::from_iter_in(
            kids.iter().map(|kid| ArrayExpressionElement::from(kid.clone_in(self.allocator))),
            &self.allocator,
        );
        self.presence(&Expression::new_array_expression(span, elements, &self.ast), span)
    }

    fn probe(&self, value: &Expression<'a>) -> Option<Expression<'a>> {
        let span = value.span();
        if self.constructs_here(value) {
            return Some(Expression::new_numeric_literal(
                span,
                1.0,
                None,
                NumberBase::Decimal,
                &self.ast,
            ));
        }
        match value {
            Expression::ParenthesizedExpression(inner) => self.probe(&inner.expression),
            Expression::TSAsExpression(inner) => self.probe(&inner.expression),
            Expression::TSNonNullExpression(inner) => self.probe(&inner.expression),
            Expression::TSSatisfiesExpression(inner) => self.probe(&inner.expression),
            Expression::ConditionalExpression(choice) => {
                let test = self.unbuilt(&choice.test)?;
                let consequent = self.probe(&choice.consequent)?;
                let alternate = self.probe(&choice.alternate)?;
                Some(Expression::new_conditional_expression(
                    span, test, consequent, alternate, &self.ast,
                ))
            }
            Expression::LogicalExpression(logical) => {
                // The left side is drawn when it decides, `0 && <b />` draws
                // "0", so it is kept as written rather than made a boolean.
                let left = self.unbuilt(&logical.left)?;
                let right = self.probe(&logical.right)?;
                Some(Expression::new_logical_expression(
                    span,
                    left,
                    logical.operator,
                    right,
                    &self.ast,
                ))
            }
            Expression::SequenceExpression(sequence) => {
                let (last, before) = sequence.expressions.split_last()?;
                let mut expressions =
                    ArenaVec::with_capacity_in(sequence.expressions.len(), &self.allocator);
                for each in before {
                    expressions.push(self.unbuilt(each)?);
                }
                expressions.push(self.probe(last)?);
                Some(Expression::new_sequence_expression(span, expressions, &self.ast))
            }
            Expression::ArrayExpression(array) => {
                let mut elements =
                    ArenaVec::with_capacity_in(array.elements.len(), &self.allocator);
                for element in &array.elements {
                    let element = match element {
                        ArrayExpressionElement::Elision(_) => element.clone_in(self.allocator),
                        ArrayExpressionElement::SpreadElement(_) => return None,
                        _ => ArrayExpressionElement::from(self.probe(element.as_expression()?)?),
                    };
                    elements.push(element);
                }
                Some(Expression::new_array_expression(span, elements, &self.ast))
            }
            // A live hole inside a Block's array: the runtime calls it, and so
            // does the probe.
            Expression::ArrowFunctionExpression(arrow)
                if !arrow.r#async
                    && arrow.params.items.is_empty()
                    && arrow.params.rest.is_none() =>
            {
                let body = arrow.body.as_expression()?;
                Some(self.thunk(self.probe(body)?, span, None))
            }
            _ => self.reads(value).then(|| value.clone_in(self.allocator)),
        }
    }

    /// A construction written in place: JSX, a compiled unit or region, a
    /// component call this pass made. It always draws, as far as a probe can
    /// tell without running it.
    fn constructs_here(&self, value: &Expression<'a>) -> bool {
        match value {
            Expression::JSXElement(_) | Expression::JSXFragment(_) => true,
            Expression::Identifier(identifier) => self.placeholder(identifier.name.as_str()),
            Expression::CallExpression(call) => match &call.callee {
                Expression::Identifier(callee) => {
                    let name = callee.name.as_str();
                    name == self.helper_name(Helper::CreateComponent)
                        || name == self.helper_name(Helper::Untrack)
                }
                _ => false,
            },
            _ => false,
        }
    }

    fn placeholder(&self, name: &str) -> bool {
        self.uids.root_index(name).is_some() || self.uids.region_index(name).is_some()
    }

    /// `value` cloned for a position the probe evaluates as written: a test,
    /// the left of `&&`. Anything goes there except a construction.
    fn unbuilt(&self, value: &Expression<'a>) -> Option<Expression<'a>> {
        let mut scan = Constructs { shaper: self, found: false };
        scan.visit_expression(value);
        (!scan.found).then(|| value.clone_in(self.allocator))
    }

    /// Whether evaluating `value` only reads. A call the compiler cannot see
    /// into might build, and a probe must never build.
    fn reads(&self, value: &Expression<'a>) -> bool {
        match value {
            Expression::NullLiteral(_)
            | Expression::BooleanLiteral(_)
            | Expression::NumericLiteral(_)
            | Expression::StringLiteral(_)
            | Expression::BigIntLiteral(_) => true,
            Expression::Identifier(identifier) => !self.placeholder(identifier.name.as_str()),
            Expression::TemplateLiteral(template) => {
                template.expressions.iter().all(|each| self.reads(each))
            }
            Expression::StaticMemberExpression(member) => self.reads(&member.object),
            Expression::ComputedMemberExpression(member) => {
                self.reads(&member.object) && self.reads(&member.expression)
            }
            Expression::UnaryExpression(unary) => self.reads(&unary.argument),
            Expression::BinaryExpression(binary) => {
                self.reads(&binary.left) && self.reads(&binary.right)
            }
            Expression::LogicalExpression(logical) => {
                self.reads(&logical.left) && self.reads(&logical.right)
            }
            Expression::ConditionalExpression(choice) => {
                self.reads(&choice.test)
                    && self.reads(&choice.consequent)
                    && self.reads(&choice.alternate)
            }
            Expression::ParenthesizedExpression(inner) => self.reads(&inner.expression),
            Expression::TSAsExpression(inner) => self.reads(&inner.expression),
            Expression::TSNonNullExpression(inner) => self.reads(&inner.expression),
            Expression::TSSatisfiesExpression(inner) => self.reads(&inner.expression),
            Expression::CallExpression(call) => {
                let Expression::Identifier(callee) = &call.callee else { return false };
                let read = matches!(callee.name.as_str(), READ | READ_ATTR)
                    || (call.arguments.is_empty()
                        && symbol_of(self.lift.scoping(), &call.callee).is_some_and(|symbol| {
                            matches!(self.lift.env().kind_of(symbol), SourceKind::Accessor)
                        }));
                read && call
                    .arguments
                    .iter()
                    .all(|argument| argument.as_expression().is_some_and(|each| self.reads(each)))
            }
            _ => false,
        }
    }
}

/// Whether a probe draws whichever way it goes, so carrying it would only
/// cost a closure.
fn always_draws(probe: &Expression<'_>) -> bool {
    match probe {
        Expression::NumericLiteral(_) => true,
        Expression::ConditionalExpression(choice) => {
            always_draws(&choice.consequent) && always_draws(&choice.alternate)
        }
        Expression::SequenceExpression(sequence) => {
            sequence.expressions.last().is_some_and(always_draws)
        }
        Expression::ArrayExpression(array) => {
            array.elements.iter().any(|element| element.as_expression().is_some_and(always_draws))
        }
        _ => false,
    }
}

fn strip<'e, 'a>(value: &'e Expression<'a>) -> &'e Expression<'a> {
    match value {
        Expression::ParenthesizedExpression(inner) => strip(&inner.expression),
        Expression::TSAsExpression(inner) => strip(&inner.expression),
        Expression::TSNonNullExpression(inner) => strip(&inner.expression),
        Expression::TSSatisfiesExpression(inner) => strip(&inner.expression),
        _ => value,
    }
}

/// Whether a construction appears anywhere under an expression, functions
/// included.
struct Constructs<'s, 'a, 'm> {
    shaper: &'s Shaper<'a, 'm>,
    found: bool,
}

impl<'a> Visit<'a> for Constructs<'_, 'a, '_> {
    fn visit_jsx_element(&mut self, _: &JSXElement<'a>) {
        self.found = true;
    }

    fn visit_jsx_fragment(&mut self, _: &JSXFragment<'a>) {
        self.found = true;
    }

    fn visit_identifier_reference(&mut self, it: &IdentifierReference<'a>) {
        let name = it.name.as_str();
        if self.shaper.placeholder(name) || name == self.shaper.helper_name(Helper::CreateComponent)
        {
            self.found = true;
        }
    }
}
