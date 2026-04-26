import { Component, ViewChild, input } from '@angular/core'
import { TestBed } from '@angular/core/testing'
import { createColumnHelper } from '@tanstack/table-core'
import { describe, expect, test } from 'vitest'
import {
  FlexRender,
  FlexRenderDirective,
  flexRenderComponent,
  injectFlexRenderContext,
} from '../../src'
import { setFixtureSignalInput, setFixtureSignalInputs } from '../test-utils'
import type { TemplateRef } from '@angular/core'
import type { ComponentFixture } from '@angular/core/testing'

interface Data {
  id: string
  title: string
  description: string
  status: 'success' | 'failed' | 'pending'
  favorite?: boolean
}

describe('FlexRenderDirective', () => {
  const helper = createColumnHelper<{}, Data>()

  test('should render primitives', () => {
    const fixture = TestBed.createComponent(TestRenderComponent)

    // Null
    setFixtureSignalInputs(fixture, {
      content: () => null,
      context: {},
    })
    expect((fixture.nativeElement as HTMLElement).matches(':empty')).toBe(true)

    // Undefined
    setFixtureSignalInputs(fixture, {
      content: () => undefined,
      context: {},
    })
    expect((fixture.nativeElement as HTMLElement).matches(':empty')).toBe(true)

    // String
    setFixtureSignalInputs(fixture, {
      content: 'My value',
      context: {},
    })
    expectPrimitiveValueIs(fixture, 'My value')

    // Numbers
    setFixtureSignalInputs(fixture, {
      content: 0,
      context: {},
    })
    expectPrimitiveValueIs(fixture, '0')

    // Functions that returns primitives
    setFixtureSignalInputs(fixture, {
      content: () => 'My value 2',
      context: {},
    })
    expectPrimitiveValueIs(fixture, 'My value 2')

    // Set again to null to be sure content has been destroyed
    setFixtureSignalInputs(fixture, {
      content: () => null,
      context: {},
    })
    expect((fixture.nativeElement as HTMLElement).matches(':empty')).toBe(true)
  })

  test('should render TemplateRef', () => {
    @Component({
      template: `
        <ng-template #template let-context>{{ context.property }}</ng-template>
      `,
      standalone: true,
    })
    class FakeTemplateRefComponent {
      @ViewChild('template', { static: true })
      templateRef!: TemplateRef<any>
    }

    const templateRef = TestBed.createComponent(FakeTemplateRefComponent)
      .componentInstance.templateRef

    const fixture = TestBed.createComponent(TestRenderComponent)
    setFixtureSignalInputs(fixture, {
      content: () => templateRef,
      context: {
        property: 'Property context value',
      },
    })

    expect(fixture.nativeElement.textContent).toEqual('Property context value')

    setFixtureSignalInput(fixture, 'context', { property: 'Updated value' })
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toEqual('Updated value')
  })

  test('should render components', () => {
    @Component({
      template: `{{ context.property }}`,
      standalone: true,
    })
    class FakeComponent {
      context = injectFlexRenderContext<{ property: string }>()
    }

    const fixture = TestBed.createComponent(TestRenderComponent)
    setFixtureSignalInputs(
      fixture,
      {
        content: () => flexRenderComponent(FakeComponent),
        context: {
          property: 'Context value',
        },
      },
      { detectChanges: true },
    )

    expect(fixture.nativeElement.textContent).toEqual('Context value')

    setFixtureSignalInput(fixture, 'context', { property: 'Updated value' })
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toEqual('Updated value')
  })

  // Skip for now, test framework (using ComponentRef.setInput) cannot recognize signal inputs
  // as component inputs
  test('should render custom components', async () => {
    @Component({
      template: `{{ row().property }}`,
      standalone: true,
    })
    class FakeComponent {
      row = input.required<{ property: string }>()

      constructor() {}
    }

    const fixture = TestBed.createComponent(TestRenderComponent)
    setFixtureSignalInputs(fixture, {
      content: () => FakeComponent,
      context: {
        row: {
          property: 'Row value',
        },
      },
    })

    expect(fixture.nativeElement.textContent).toEqual('Row value')

    setFixtureSignalInput(fixture, 'context', {
      row: { property: 'Updated value' },
    })
    await fixture.whenRenderingDone()
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toEqual('Updated value')
  })

  test('should switch between different flexRenderComponent types', async () => {
    @Component({
      template: `Component A: {{ context.value }}`,
      standalone: true,
    })
    class ComponentA {
      context = injectFlexRenderContext<{ value: string }>()
    }

    @Component({
      template: `Component B: {{ context.value }}`,
      standalone: true,
    })
    class ComponentB {
      context = injectFlexRenderContext<{ value: string }>()
    }

    @Component({
      template: `
        <ng-container *flexRender="getContent(); props: context(); let renderValue">
          <div [innerHTML]="renderValue"></div>
        </ng-container>
      `,
      standalone: true,
      imports: [FlexRender],
    })
    class ConditionalRenderComponent {
      readonly useComponentA = input(true)
      readonly context = input.required<{ value: string }>()

      getContent = () => {
        if (this.useComponentA()) {
          return flexRenderComponent(ComponentA)
        }
        return flexRenderComponent(ComponentB)
      }
    }

    const fixture = TestBed.createComponent(ConditionalRenderComponent)
    setFixtureSignalInputs(fixture, {
      useComponentA: true,
      context: { value: 'test' },
    })
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toContain('Component A: test')
    expect(fixture.nativeElement.querySelector('div')).toBeDefined()

    // Switch to component B
    setFixtureSignalInput(fixture, 'useComponentA', false)
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toContain('Component B: test')

    // Switch back to component A
    setFixtureSignalInput(fixture, 'useComponentA', true)
    fixture.detectChanges()

    expect(fixture.nativeElement.textContent).toContain('Component A: test')
  })
})

@Component({
  selector: 'app-test-render',
  template: `
    <ng-container *flexRender="content(); props: context(); let renderValue">
      <span [innerHTML]="renderValue"></span>
    </ng-container>
  `,
  standalone: true,
  imports: [FlexRender],
})
class TestRenderComponent {
  readonly content = input.required<FlexRenderAllowedContent>()

  readonly context = input.required<Record<string, unknown>>()
}

type FlexRenderAllowedContent = ReturnType<
  FlexRenderDirective<
    any,
    any,
    NonNullable<unknown>,
    NonNullable<unknown>
  >['content']
>

function expectPrimitiveValueIs(
  fixture: ComponentFixture<unknown>,
  value: unknown,
) {
  expect(fixture.nativeElement.matches(':empty')).toBe(false)
  const span = fixture.nativeElement.querySelector('span')
  expect(span).toBeDefined()
  expect(span.innerHTML).toEqual(value)
}
